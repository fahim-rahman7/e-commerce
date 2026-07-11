const { checkout } = require("../controllers/orderController");
const route = require("express").Router();



route.post("/checkout", checkout);

module.exports = route;