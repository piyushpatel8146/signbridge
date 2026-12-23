import mongoose from "mongoose";

// Human-in-the-loop corrections: every time a user fixes a wrong letter the
// landmarks are stored, and /api/feedback/export.csv returns them in the exact
// schema ml/src/train.py expects -> continuous improvement of the model.
const feedbackSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    predicted: { type: String, required: true },
    corrected: { type: String, required: true },
    confidence: Number,
    handedness: { type: String, enum: ["Left", "Right"], default: "Right" },
    landmarks: {
      type: [[Number]],
      validate: (v) => v.length === 21 && v.every((p) => p.length === 3),
    },
    modelVersion: String,
  },
  { timestamps: true },
);

export default mongoose.model("Feedback", feedbackSchema);
