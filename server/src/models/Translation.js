import mongoose from "mongoose";

const letterSchema = new mongoose.Schema(
  { label: String, confidence: Number, t: Number },
  { _id: false },
);

const translationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    text: { type: String, required: true, maxlength: 2000 },
    letters: { type: [letterSchema], default: [] },
    avgConfidence: { type: Number, min: 0, max: 1 },
    durationMs: Number,
    modelVersion: String,
    starred: { type: Boolean, default: false },
  },
  { timestamps: true },
);

translationSchema.index({ user: 1, createdAt: -1 });
translationSchema.index({ text: "text" });

export default mongoose.model("Translation", translationSchema);
