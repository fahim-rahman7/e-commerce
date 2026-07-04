const mongoose = require("mongoose");

const dbConfig = async () => {
  try {
    await mongoose.connect(process.env.DB_URL);
    console.log("Db Connected!");
  } catch (error) {
    console.log("MongoDB Error:", error);
  }
};

module.exports = dbConfig;