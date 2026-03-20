#![no_main]
#![no_std]

use alloy_core::{
    sol,
    sol_types::{SolCall, SolEvent},
};
use pallet_revive_uapi::{HostFn, HostFnImpl as api, ReturnFlags, StorageFlags};

extern crate alloc;
use alloc::vec;
use alloc::vec::Vec;

sol!("NeuroForge.sol");

#[global_allocator]
static mut ALLOC: picoalloc::Mutex<picoalloc::Allocator<picoalloc::ArrayPointer<65536>>> = {
    static mut ARRAY: picoalloc::Array<65536> = picoalloc::Array([0u8; 65536]);
    picoalloc::Mutex::new(picoalloc::Allocator::new(unsafe {
        picoalloc::ArrayPointer::new(&raw mut ARRAY)
    }))
};

#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! {
    unsafe {
        core::arch::asm!("unimp");
        core::hint::unreachable_unchecked();
    }
}

const PFX_MODEL_META: u8 = 0x01;
const PFX_LAYER_CFG: u8 = 0x02;
const PFX_WEIGHTS: u8 = 0x03;
const PFX_BIASES: u8 = 0x04;
const PFX_MODEL_READY: u8 = 0x05;

fn storage_key(prefix: u8, a: u64, b: u64, c: u64) -> [u8; 32] {
    let mut key = [0u8; 32];
    key[0] = prefix;
    key[1..9].copy_from_slice(&a.to_le_bytes());
    key[9..17].copy_from_slice(&b.to_le_bytes());
    key[17..25].copy_from_slice(&c.to_le_bytes());
    key
}

fn store_bytes(key: &[u8; 32], data: &[u8]) {
    api::set_storage(StorageFlags::empty(), key, data);
}

fn load_bytes(key: &[u8; 32], max_len: usize) -> Option<Vec<u8>> {
    let mut buf = vec![0u8; max_len];
    let mut output = buf.as_mut_slice();
    match api::get_storage(StorageFlags::empty(), key, &mut output) {
        Ok(_) => {
            let len = output.len();
            buf.truncate(len);
            Some(buf)
        }
        Err(_) => None,
    }
}

fn store_model_meta(model_id: u64, layer_count: u64, input_dim: u64, output_dim: u64) {
    let key = storage_key(PFX_MODEL_META, model_id, 0, 0);
    let mut data = [0u8; 24];
    data[0..8].copy_from_slice(&layer_count.to_le_bytes());
    data[8..16].copy_from_slice(&input_dim.to_le_bytes());
    data[16..24].copy_from_slice(&output_dim.to_le_bytes());
    store_bytes(&key, &data);
}

fn load_model_meta(model_id: u64) -> Option<(u64, u64, u64)> {
    let key = storage_key(PFX_MODEL_META, model_id, 0, 0);
    let data = load_bytes(&key, 24)?;
    if data.len() < 24 { return None; }
    let lc = u64::from_le_bytes(data[0..8].try_into().ok()?);
    let id = u64::from_le_bytes(data[8..16].try_into().ok()?);
    let od = u64::from_le_bytes(data[16..24].try_into().ok()?);
    Some((lc, id, od))
}

fn store_layer_config(model_id: u64, layer_idx: u64, rows: u64, cols: u64, activation: u8) {
    let key = storage_key(PFX_LAYER_CFG, model_id, layer_idx, 0);
    let mut data = [0u8; 17];
    data[0..8].copy_from_slice(&rows.to_le_bytes());
    data[8..16].copy_from_slice(&cols.to_le_bytes());
    data[16] = activation;
    store_bytes(&key, &data);
}

fn load_layer_config(model_id: u64, layer_idx: u64) -> Option<(u64, u64, u8)> {
    let key = storage_key(PFX_LAYER_CFG, model_id, layer_idx, 0);
    let data = load_bytes(&key, 17)?;
    if data.len() < 17 { return None; }
    let rows = u64::from_le_bytes(data[0..8].try_into().ok()?);
    let cols = u64::from_le_bytes(data[8..16].try_into().ok()?);
    Some((rows, cols, data[16]))
}

const SCALE: i32 = 128;

fn matmul_i8(input: &[i8], weights: &[i8], bias: &[i8], k: usize, n: usize) -> Vec<i8> {
    let mut output = vec![0i8; n];
    for j in 0..n {
        let mut acc: i32 = (bias[j] as i32) * SCALE;
        for p in 0..k {
            acc += (input[p] as i32) * (weights[p * n + j] as i32);
        }
        let val = acc / SCALE;
        output[j] = val.clamp(-128, 127) as i8;
    }
    output
}

fn relu(data: &mut [i8]) {
    for v in data.iter_mut() {
        if *v < 0 { *v = 0; }
    }
}

fn sigmoid(data: &mut [i8]) {
    for v in data.iter_mut() {
        let x = *v as i32;
        *v = if x <= -4 { 0 }
             else if x >= 4 { 127 }
             else { (64 + x * 16).clamp(0, 127) as i8 };
    }
}

fn softmax(data: &mut [i8]) {
    if data.is_empty() { return; }
    let max_val = *data.iter().max().unwrap_or(&0);
    let mut sum: i32 = 0;
    let mut exp_vals: Vec<i32> = Vec::with_capacity(data.len());
    for v in data.iter() {
        let shifted = (*v as i32) - (max_val as i32);
        let exp_v = (127 + shifted * 32).clamp(1, 127);
        exp_vals.push(exp_v);
        sum += exp_v;
    }
    if sum > 0 {
        for (i, v) in data.iter_mut().enumerate() {
            *v = ((exp_vals[i] * 127) / sum).clamp(0, 127) as i8;
        }
    }
}

fn apply_activation(data: &mut [i8], act: u8) {
    match act {
        1 => relu(data),
        2 => sigmoid(data),
        3 => softmax(data),
        _ => {}
    }
}

fn forward_pass(model_id: u64, inputs: &[i8]) -> Option<Vec<i8>> {
    let (layer_count, _input_dim, _output_dim) = load_model_meta(model_id)?;
    let mut current = inputs.to_vec();
    for layer_idx in 0..layer_count {
        let (rows, cols, activation) = load_layer_config(model_id, layer_idx)?;
        let rows = rows as usize;
        let cols = cols as usize;
        let w_key = storage_key(PFX_WEIGHTS, model_id, layer_idx, 0);
        let weights_raw = load_bytes(&w_key, rows * cols)?;
        let weights: Vec<i8> = weights_raw.iter().map(|&b| b as i8).collect();
        let b_key = storage_key(PFX_BIASES, model_id, layer_idx, 0);
        let biases_raw = load_bytes(&b_key, cols)?;
        let biases: Vec<i8> = biases_raw.iter().map(|&b| b as i8).collect();
        let mut result = matmul_i8(&current, &weights, &biases, rows, cols);
        apply_activation(&mut result, activation);
        current = result;
    }
    Some(current)
}

fn encode_u256(val: u64) -> [u8; 32] {
    let mut out = [0u8; 32];
    out[24..32].copy_from_slice(&val.to_be_bytes());
    out
}

fn decode_u256(data: &[u8]) -> u64 {
    if data.len() < 32 { return 0; }
    u64::from_be_bytes(data[24..32].try_into().unwrap_or([0u8; 8]))
}

fn encode_bool(val: bool) -> [u8; 32] {
    let mut out = [0u8; 32];
    out[31] = if val { 1 } else { 0 };
    out
}

#[no_mangle]
#[polkavm_derive::polkavm_export]
pub extern "C" fn deploy() {}

#[no_mangle]
#[polkavm_derive::polkavm_export]
pub extern "C" fn call() {
    let call_data_len = api::call_data_size();
    let mut call_data = vec![0u8; call_data_len as usize];
    api::call_data_copy(&mut call_data, 0);

    if call_data.len() < 4 {
        api::return_value(ReturnFlags::REVERT, b"Input too short");
    }

    let selector: [u8; 4] = call_data[0..4].try_into().unwrap();
    let params = &call_data[4..];

    match selector {
        NeuroForge::registerModelCall::SELECTOR => {
            if params.len() < 128 {
                api::return_value(ReturnFlags::REVERT, b"Bad params");
            }
            let model_id = decode_u256(&params[0..32]);
            let layer_count = decode_u256(&params[32..64]);
            let input_dim = decode_u256(&params[64..96]);
            let output_dim = decode_u256(&params[96..128]);
            store_model_meta(model_id, layer_count, input_dim, output_dim);
            let ready_key = storage_key(PFX_MODEL_READY, model_id, 0, 0);
            store_bytes(&ready_key, &[0u8; 8]);
            let topics = [NeuroForge::ModelRegistered::SIGNATURE_HASH.0];
            let mut edata = [0u8; 128];
            edata[0..32].copy_from_slice(&encode_u256(model_id));
            edata[32..64].copy_from_slice(&encode_u256(layer_count));
            edata[64..96].copy_from_slice(&encode_u256(input_dim));
            edata[96..128].copy_from_slice(&encode_u256(output_dim));
            api::deposit_event(&topics, &edata);
        }

        NeuroForge::uploadLayerWeightsCall::SELECTOR => {
            if params.len() < 224 {
                api::return_value(ReturnFlags::REVERT, b"Bad params");
            }
            let model_id = decode_u256(&params[0..32]);
            let layer_idx = decode_u256(&params[32..64]);
            let rows = decode_u256(&params[64..96]);
            let cols = decode_u256(&params[96..128]);
            let weights_offset = decode_u256(&params[128..160]) as usize;
            let biases_offset = decode_u256(&params[160..192]) as usize;
            let activation = params[223];
            let w_len = decode_u256(&params[weights_offset..weights_offset + 32]) as usize;
            let mut weights = vec![0u8; w_len];
            for i in 0..w_len {
                let slot = weights_offset + 32 + i * 32;
                if slot + 32 <= params.len() { weights[i] = params[slot + 31]; }
            }
            let b_len = decode_u256(&params[biases_offset..biases_offset + 32]) as usize;
            let mut biases = vec![0u8; b_len];
            for i in 0..b_len {
                let slot = biases_offset + 32 + i * 32;
                if slot + 32 <= params.len() { biases[i] = params[slot + 31]; }
            }
            store_layer_config(model_id, layer_idx, rows, cols, activation);
            let w_key = storage_key(PFX_WEIGHTS, model_id, layer_idx, 0);
            store_bytes(&w_key, &weights);
            let b_key = storage_key(PFX_BIASES, model_id, layer_idx, 0);
            store_bytes(&b_key, &biases);
            let ready_key = storage_key(PFX_MODEL_READY, model_id, 0, 0);
            let count = load_bytes(&ready_key, 8)
                .map(|d| u64::from_le_bytes(d[0..8].try_into().unwrap_or([0u8; 8])))
                .unwrap_or(0);
            store_bytes(&ready_key, &(count + 1).to_le_bytes());
            let topics = [NeuroForge::LayerWeightsUploaded::SIGNATURE_HASH.0];
            let mut edata = [0u8; 64];
            edata[0..32].copy_from_slice(&encode_u256(model_id));
            edata[32..64].copy_from_slice(&encode_u256(layer_idx));
            api::deposit_event(&topics, &edata);
        }

        NeuroForge::inferCall::SELECTOR => {
            if params.len() < 64 {
                api::return_value(ReturnFlags::REVERT, b"Bad params");
            }
            let model_id = decode_u256(&params[0..32]);
            let inputs_offset = decode_u256(&params[32..64]) as usize;
            let i_len = decode_u256(&params[inputs_offset..inputs_offset + 32]) as usize;
            let mut inputs = vec![0i8; i_len];
            for i in 0..i_len {
                let slot = inputs_offset + 32 + i * 32;
                if slot + 32 <= params.len() { inputs[i] = params[slot + 31] as i8; }
            }
            let result = match forward_pass(model_id, &inputs) {
                Some(r) => r,
                None => {
                    api::return_value(ReturnFlags::REVERT, b"Inference failed");
                }
            };
            let max_abs = result.iter().map(|x| (*x as i32).unsigned_abs()).max().unwrap_or(0);
            let confidence = ((max_abs * 255) / 128).min(255) as u8;
            let mut response = Vec::new();
            response.extend_from_slice(&encode_u256(64));
            let mut conf_slot = [0u8; 32];
            conf_slot[31] = confidence;
            response.extend_from_slice(&conf_slot);
            response.extend_from_slice(&encode_u256(result.len() as u64));
            for &v in &result {
                let mut slot = [0u8; 32];
                slot[31] = v as u8;
                response.extend_from_slice(&slot);
            }
            let topics = [NeuroForge::InferenceExecuted::SIGNATURE_HASH.0];
            let mut edata = [0u8; 64];
            edata[0..32].copy_from_slice(&encode_u256(model_id));
            edata[63] = confidence;
            api::deposit_event(&topics, &edata);
            api::return_value(ReturnFlags::empty(), &response);
        }

        NeuroForge::getModelInfoCall::SELECTOR => {
            let model_id = decode_u256(&params[0..32]);
            match load_model_meta(model_id) {
                Some((layer_count, input_dim, output_dim)) => {
                    let ready_key = storage_key(PFX_MODEL_READY, model_id, 0, 0);
                    let uploaded = load_bytes(&ready_key, 8)
                        .map(|d| u64::from_le_bytes(d[0..8].try_into().unwrap_or([0u8; 8])))
                        .unwrap_or(0);
                    let is_ready = uploaded >= layer_count;
                    let mut resp = [0u8; 128];
                    resp[0..32].copy_from_slice(&encode_u256(layer_count));
                    resp[32..64].copy_from_slice(&encode_u256(input_dim));
                    resp[64..96].copy_from_slice(&encode_u256(output_dim));
                    resp[96..128].copy_from_slice(&encode_bool(is_ready));
                    api::return_value(ReturnFlags::empty(), &resp);
                }
                None => {
                    api::return_value(ReturnFlags::REVERT, b"Not found");
                }
            }
        }

        NeuroForge::benchmarkCall::SELECTOR => {
            let model_id = decode_u256(&params[0..32]);
            if let Some((_, input_dim, _)) = load_model_meta(model_id) {
                let dummy = vec![64i8; input_dim as usize];
                let _ = forward_pass(model_id, &dummy);
            }
            api::return_value(ReturnFlags::empty(), &encode_u256(0));
        }

        _ => {
            api::return_value(ReturnFlags::REVERT, b"Unknown function");
        }
    }
}
