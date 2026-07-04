const multer = require("multer");
const upload = multer();

const handleUploadFields = (fields) => {
    const middleware = upload.fields(fields);
    return (req, res, next) => {
      middleware(req, res, (err) => {
        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_UNEXPECTED_FILE") {
            return res.status(400).send({ 
              message: `Unexpected file field name or maximum file count exceeded. Please ensure your file fields are named exactly 'thumbnail' (max 1) or 'images' (max 4).` 
            });
          }
          return res.status(400).send({ message: err.message });
        } else if (err) {
          return res.status(500).send({ message: "An unknown file upload error occurred." });
        }
        next();
      });
    };
  };

  module.exports = { handleUploadFields }