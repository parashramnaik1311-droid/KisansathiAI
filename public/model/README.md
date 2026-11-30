# Custom Offline Crop Disease Model (`/public/model/`)

The AI Crop Disease Scanner (`src/lib/cropScanner.ts`) automatically checks for a custom TensorFlow.js Layers/Graph model at:

- `/public/model/model.json` (plus its shard `.bin` files)

### How to swap in your own trained PlantVillage / Maharashtra Crop model:
1. Train your model in Python / Keras or Google Teachable Machine with the 8 classes listed in `CUSTOM_MODEL_CLASSES` inside `src/data/remedies.js`:
   `healthy`, `early_blight`, `late_blight`, `powdery_mildew`, `rust`, `purple_blotch`, `red_rot`, `bacterial_blight`
2. Export it to TensorFlow.js format (`tensorflowjs_converter --input_format=keras model.h5 public/model/`).
3. Place `model.json` and `group1-shard1of1.bin` inside this `/public/model/` directory.
4. No code changes required — the scanner detects `/model/model.json` automatically and falls back cleanly to MobileNet + local TensorFlow.js spectral/lesion analysis when no custom model is present.
