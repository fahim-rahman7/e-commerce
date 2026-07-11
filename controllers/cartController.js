const { isValidId } = require("../helpers/utils");
const cartSchema = require("../models/cartSchema");
const productSchema = require("../models/productSchema");

const addToCart = async (req, res) => {
    try {
        const {productId, sku, quantity} = req.body;
        if (!productId || !sku || !quantity) return res.status(400).send({message: "invalid request"});
        
        const productData = await productSchema.findById(productId)

        const discountedPriceOfAProduct = productData.price-(productData.price*productData.discountPercentage/100);
        const subtotal = discountedPriceOfAProduct * quantity;

        const existingCart = await cartSchema.findOne({user:req.user._id})

        if(existingCart){

           const duplicateSku = existingCart.items.some((product_item)=>product_item.sku===sku)
           if(duplicateSku) return res.status(400).send({message: "This Product already exist in Cart"})
            existingCart.items.push({
                product:productId,
                sku,
                quantity,
                subtotal
            })
            await existingCart.save();
            return res.status(200).send({ cartData: existingCart });

        } else {

            const cartData = new cartSchema({
                user:req.user._id,
                items:[{
                    product:productId,
                    sku,
                    quantity,
                    subtotal
                }]
            })
            await cartData.save()
            res.status(201).send({cartData})
        }
        
    } catch (error) {
        console.log(error);
        res.status(500).send({ message: "Internal Server Error." })
    }
}

const getCart = async (req, res) => {
    try {
        const cart = await cartSchema.find({user:req.user._id})
        res.status(200).send(cart)
    } catch (error) {
        console.log(error);
        res.status(200).send({message: "Internal Server Error"})
    }
}

const updateCart = async (req, res) => {
    try {
        const {productId, itemId, quantity} = req.body;
        if(quantity < 1) return res.status(400).send({message: "Quantity Must Be More Than 1"});
        if(!productId || !itemId || !quantity) return res.status(400).send({message: "Invalid Request"});
        if(!isValidId([productId, itemId])) return res.status(400).send({message: "Invalid Request"})
        const productData = await productSchema.findById(productId)

        const discountedPriceOfAProduct = productData.price-(productData.price*productData.discountPercentage/100);
        const subtotal = discountedPriceOfAProduct * quantity;
        const updatedCart = await cartSchema.findOneAndUpdate({user:req.user._id,"items._id": itemId},{$set:{"items.$.quantity": quantity,"items.$.subtotal": subtotal}},{ returnDocument: "after" });

        updatedCart.totalItems = updatedCart.items.reduce(
            (acc, item) => acc + item.quantity,
            0
          );
          await updatedCart.save();

        res.status(200).send(updatedCart) 
    } catch (error) {
        console.log(error);
        res.status(200).send({message: "Internal Server Error"})
    }
}
module.exports = {addToCart, getCart, updateCart}