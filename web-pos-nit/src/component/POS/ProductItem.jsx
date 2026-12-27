import { Button, Image } from "antd";
import { MdOutlineShoppingCart } from "react-icons/md";
import style from "./ProductItem.module.css";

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
  barcode,
}) {
  const imageUrl = image
    ? /^https?:\/\//i.test(image)
      ? image
      : `${String(baseUrl || "").replace(/\/api\/?$/, "")}${image}`
    : null;
  const basePrice =
    price === null || price === undefined || price === "" ? null : Number(price);
  const discountValue =
    discount === null || discount === undefined || discount === ""
      ? 0
      : Number(discount);
  const hasValidPrice = Number.isFinite(basePrice) && basePrice >= 0;
  const hasValidDiscount = Number.isFinite(discountValue) && discountValue >= 0;
  const finalPrice =
    hasValidPrice && hasValidDiscount
      ? basePrice - (basePrice * discountValue) / 100
      : null;
  const hasDiscount = hasValidDiscount && discountValue > 0;
  const stockQuantity = Number(qty);
  const cartQuantity = Number(cart_qty ?? 0);
  const isOutOfStock = !Number.isFinite(stockQuantity) || stockQuantity <= 0;
  const isLowStock = !isOutOfStock && stockQuantity <= 5;
  const isAtStockLimit =
    Number.isFinite(cartQuantity) && cartQuantity >= stockQuantity;

  const stockLabel = isOutOfStock
    ? "Out of Stock"
    : isLowStock
      ? `Low: ${stockQuantity}`
      : `Stock: ${stockQuantity}`;
  const stockClass = isOutOfStock
    ? style.stockOut
    : isLowStock
      ? style.stockLow
      : style.stockAvailable;

  return (
    <div className={style.container}>
      <div className={style.cardMeta}>
        <span className={style.barcodeBadge}>{barcode || "No code"}</span>
        <span className={`${style.stockBadge} ${stockClass}`}>{stockLabel}</span>
      </div>

      <div className={style.imageWrap}>
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={name}
            className={style.image}
            preview={{ cover: <span className={style.previewMask}>Preview</span> }}
          />
        ) : (
          <div className={style.imagePlaceholder}>No image</div>
        )}
      </div>

      <div className={style.p_des}>
        {category_name || "Product"}
        {brand ? ` • ${brand}` : ""}
      </div>

      <div className={style.p_name} title={name}>
        {name}
      </div>

      <div className={style.p_submeta}>
        {typeof Description === "string" && Description.trim() && (
          <div className={style.p_description}>{Description.trim()}</div>
        )}
        {typeof warranty === "string" && warranty.trim() && (
          <div className={style.p_warranty}>Warranty: {warranty.trim()}</div>
        )}
      </div>

      <div className={style.purchaseRow}>
        <div className={style.p_price_container}>
          <div className={style.p_price_left}>
            {hasValidPrice && hasValidDiscount && hasDiscount && (
              <>
                <span className={style.p_price}>${basePrice.toFixed(2)}</span>
                <span className={style.p_dis}>
                  -{discountValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}%
                </span>
              </>
            )}
          </div>
          <span className={style.p_final_price}>
            {hasValidPrice && hasValidDiscount
              ? `$${(hasDiscount ? finalPrice : basePrice).toFixed(2)}`
              : "Unavailable"}
          </span>
        </div>

        <Button
          type="primary"
          className={`${style.addButton} ${cartQuantity > 0 ? style.addButtonActive : ""}`}
          icon={<MdOutlineShoppingCart />}
          onClick={handleAdd}
          disabled={!hasValidPrice || !hasValidDiscount || isOutOfStock || isAtStockLimit}
          aria-label={`Add ${name} to cart`}
        >
          {cartQuantity > 0 ? `Add to Cart (${cartQuantity})` : "Add to Cart"}
        </Button>
      </div>
    </div>
  );
}

export default ProductItem;
