import { Button } from 'antd'
import { MdAdd, MdDeleteOutline, MdInventory2, MdRemove } from 'react-icons/md'
import style from "./BillItem.module.css"

function BillItem({
  name,
  image,
  baseUrl,
  price,
  discount,
  quantity = 0,
  canIncrease = true,
  pricesVisible = true,
  onIncrease,
  onDecrease,
  onRemove,
}) {
  const imageUrl = image
    ? /^https?:\/\//i.test(image)
      ? image
      : `${String(baseUrl || "").replace(/\/api\/?$/, "")}${image}`
    : null;
  const basePrice = price === null || price === undefined || price === ""
    ? null
    : Number(price);
  const discountValue = Math.min(
    100,
    discount === null || discount === undefined || discount === ""
      ? 0
      : Number(discount)
  );
  const hasValidPrice = Number.isFinite(basePrice) && basePrice >= 0;
  const hasValidDiscount = Number.isFinite(discountValue) && discountValue >= 0;
  const finalPrice = hasValidPrice && hasValidDiscount
    ? Number((basePrice * (1 - discountValue / 100)).toFixed(2))
    : null;
  const lineTotal = hasValidPrice && hasValidDiscount && quantity > 0
    ? Number(finalPrice.toFixed(2)) * quantity
    : null;

  return (
    <div className={style.container}>
      <div className={style.thumbWrap}>
        {imageUrl ? (
          <img src={imageUrl} alt={name} className={style.thumbImage} />
        ) : (
          <span className={style.thumbPlaceholder} aria-hidden="true">
            <MdInventory2 />
          </span>
        )}
      </div>
      <div className={style.itemInfo}>
        <div className={style.p_name}>{name}</div>
        {pricesVisible && (
          <div className={style.p_final_price}>
            {hasValidPrice && hasValidDiscount
              ? `$${finalPrice.toFixed(2)}`
              : "Price unavailable"}
          </div>
        )}
      </div>
      <div className={style.itemActions}>
        <div className={style.quantityControls}>
          <Button
            size="small"
            icon={<MdRemove />}
            onClick={onDecrease}
            aria-label={`Decrease ${name} quantity`}
          />
          <span className={style.quantity} aria-live="polite">{quantity}</span>
          <Button
            size="small"
            icon={<MdAdd />}
            className={style.increaseButton}
            onClick={onIncrease}
            disabled={!canIncrease}
            aria-label={`Increase ${name} quantity`}
          />
        </div>
        {pricesVisible && lineTotal !== null && (
          <div className={style.lineTotal}>
            <strong>${lineTotal.toFixed(2)}</strong>
          </div>
        )}
        <Button
          type="text"
          danger
          size="small"
          className={style.removeButton}
          icon={<MdDeleteOutline />}
          onClick={onRemove}
          aria-label={`Remove ${name} from cart`}
          title="Remove item"
        />
      </div>
    </div>
  )
}

export default BillItem