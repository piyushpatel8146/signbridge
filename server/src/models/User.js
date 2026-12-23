import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    preferences: {
      voice: { type: String, default: "" },
      speechRate: { type: Number, default: 1, min: 0.5, max: 2 },
      holdMs: { type: Number, default: 900, min: 300, max: 3000 },
      minConfidence: { type: Number, default: 0.7, min: 0.3, max: 0.99 },
      autoSpace: { type: Boolean, default: true },
    },
  },
  { timestamps: true },
);

userSchema.methods.toPublic = function toPublic() {
  return { id: this._id, name: this.name, email: this.email, preferences: this.preferences, createdAt: this.createdAt };
};

export default mongoose.model("User", userSchema);
