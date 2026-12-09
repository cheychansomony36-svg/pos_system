import { Button, Image } from 'antd'
import style from "./ProductItem.module.css";
import { MdAddCircle } from 'react-icons/md';

function ProductItem({
    name,
    image,
    category_name,
    brand,
    Description,
    warranty,
    price,
    discount,
    qty,
    baseUrl,
    handleAdd,
    cart_qty,
    barcode
}) {
  const imageUrl = image
    ? /^https?:\/\//i.test(image)
      ? image
      : `${String(baseUrl || "").replace(/\/api\/?$/, "")}${image}`
    : null;
  const basePrice = price === null || price === undefined || price === ""
    ? null
    : Number(price);
  const discountValue = discount === null || discount === undefined || discount === ""
    ? 0
    : Number(discount);
  const hasValidPrice = Number.isFinite(basePrice) && basePrice >= 0;
  const hasValidDiscount = Number.isFinite(discountValue) && discountValue >= 0;
  const finalPrice = hasValidPrice && hasValidDiscount
    ? basePrice - (basePrice * discountValue / 100)
    : null;
  const hasDiscount = hasValidDiscount && discountValue > 0;
  const stockQuantity = Number(qty);
  const cartQuantity = Number(cart_qty ?? 0);
  const isOutOfStock = !Number.isFinite(stockQuantity) || stockQuantity <= 0;
  const isLowStock = !isOutOfStock && stockQuantity <= 5;
  const isAtStockLimit = Number.isFinite(cartQuantity) && cartQuantity >= stockQuantity;
  const stockLabel = isOutOfStock
    ? "Out of Stock"
    : isLowStock
      ? `Stock: ${stockQuantity} Low`
      : `Stock: ${stockQuantity}`;
  const stockClass = isOutOfStock
    ? style.stockOut
    : isLowStock
      ? style.stockLow
      : style.stockAvailable;
  return (
    <div className={style.container}>
        <div className={style.imageWrap}>
          {imageUrl ? <Image
            src={imageUrl}
            alt={name}
            className={style.image}
            preview={{ cover: <span className={style.previewMask}>Preview</span> }}
          /> : <div className={style.imagePlaceholder}>No image</div>}
        </div>
        <div className={style.p_name}>{name} | {barcode}</div>
        <div className={style.p_des}>{category_name}{brand ? ` | ${brand}` : ""}</div>
        {typeof Description === "string" && Description.trim() && (
          <div className={style.p_description}>{Description.trim()}</div>
        )}
        {typeof warranty === "string" && warranty.trim() && (
          <div className={style.p_warranty}>Warranty: {warranty.trim()}</div>
        )}
          {hasValidPrice && hasValidDiscount && hasDiscount ? (
          <div className={style.p_price_container}>
           <div className={style.p_price}>${basePrice.toFixed(2)}</div>
          <div className={style.p_dis}>-{discountValue.toFixed(2)}%</div>
          <div className={style.p_final_price}>${finalPrice.toFixed(2)}</div>
          </div>
          ) : (
          <div className={style.p_price_container}>
           <div className={style.p_final_price}>
             {hasValidPrice && hasValidDiscount ? `$${basePrice.toFixed(2)}` : "Price unavailable"}
           </div>
          </div>
          )}
        <div className={style.stockRow}>
          <span className={`${style.stockBadge} ${stockClass}`}>
            {stockLabel}
          </span>
        </div>
        <div className={style.btnAddContainer}>
            <Button
              type="primary"
              className={style.addButton}
              icon={<MdAddCircle />}
              onClick={handleAdd}
              disabled={!hasValidPrice || !hasValidDiscount || isOutOfStock || isAtStockLimit}
              aria-label={`Add ${name} to cart`}
            >
              Add to Cart
            </Button>
        </div>
    </div>
  )
}

export default ProductItem