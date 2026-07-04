const mongoose = require("mongoose");

const categorySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true
  },
    thumbnail: {
      type: String,
      //   required: true,
    },
    isActive: {
      type: Boolean,
      default: true
  }
  },
  { timestamps: true },
);

module.exports = mongoose.model("category", categorySchema);