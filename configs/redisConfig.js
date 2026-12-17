const redis = require("redis");

const client = redis.createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
});

client.on("error", (err) => {
  console.log("Redis Error:", err);
});

(async () => {
  try {
    await client.connect();
    console.log("Redis Connected Successfully");
  } catch (error) {
    console.log("Redis Connection Failed:", error);
  }
})();

module.exports = client; 