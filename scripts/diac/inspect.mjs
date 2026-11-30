// Print the ONNX model's inputs/outputs (names, types, shapes).
import ort from 'onnxruntime-node';
const path = process.argv[2] ?? new URL('./models/catt_eo.int8.onnx', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const s = await ort.InferenceSession.create(path, { intraOpNumThreads: 1, interOpNumThreads: 1 });
console.log('inputs', s.inputNames, JSON.stringify(s.inputMetadata, null, 1));
console.log('outputs', s.outputNames, JSON.stringify(s.outputMetadata, null, 1));
