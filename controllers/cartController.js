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

module.exports = {addToCart}