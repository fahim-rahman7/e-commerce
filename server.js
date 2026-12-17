require("dotenv").config(); 
const express = require("express");
const cors = require("cors");
const app = express();
const cookieParser = require('cookie-parser')
const dns = require("node:dns/promises");
const router = require("./routes");


const dbConfig = require("./configs/dbConfig");
const redisClient = require("./configs/redisConfig");

dns.setServers(["8.8.8.8", "8.8.4.4"]); 

dbConfig(); 

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173",
  credentials: true 
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(router);

const PORT = process.env.PORT;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});