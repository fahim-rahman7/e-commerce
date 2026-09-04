const express = require("express");
const { addToCart, getCart, updateCart, removeFromCart } = require("../controllers/cartController");
const route = express.Router();


route.post("/add", addToCart)
route.get("/userCart", getCart)
route.put("/updateCart", updateCart)
route.delete("/deleteCart", removeFromCart) 

module.exports = route;