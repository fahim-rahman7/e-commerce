const express = require("express");
const { addToCart, getCart, updateCart } = require("../controllers/cartController");
const route = express.Router();


route.post("/add", addToCart)
route.get("/userCart", getCart)
route.put("/updateCart", updateCart)

module.exports = route;