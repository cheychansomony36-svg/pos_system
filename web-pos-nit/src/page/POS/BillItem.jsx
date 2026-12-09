import { Button, Col, Row } from 'antd'
import { MdAdd, MdDeleteOutline, MdRemove } from 'react-icons/md'
import style from "./BillItem.module.css"

function BillItem({
  name,
  image,
  brand,
  category_name,
  price,
  discount,
  customerDiscount = 0,
  barcode,
  quantity = 0,
  canIncrease = true,
  baseUrl,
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
      : Number(discount) +
        Number(customerDiscount || 0)
  );
  const hasValidPrice = Number.isFinite(basePrice) && basePrice >= 0;
  const hasValidDiscount = Number.isFinite(discountValue) && discountValue >= 0;
  const finalPrice = hasValidPrice && hasValidDiscount
    ? basePrice - (basePrice * discountValue / 100)
    : null;
  const hasDiscount = hasValidDiscount && discountValue > 0;
  const lineTotal = hasValidPrice && hasValidDiscount && quantity > 0
    ? Number(finalPrice.toFixed(2)) * quantity
    : null;

  return (
    <div className={style.container}>
      <Row gutter={8} align="middle">
         <Col flex="60px">
          {imageUrl ? (
            <img src={imageUrl} alt={name} className={style.image} />
          ) : (
            <div className={style.imagePlaceholder} />
          )}
         </Col>
         <Col flex="auto">
         <div className={style.p_name}>{name} | {barcode}</div>
         <div>
        {category_name} | {brand}
        </div>
        {
          hasValidPrice && hasValidDiscount && hasDiscount ? (
             <div className={style.p_price_container}>
             <div className={style.p_price}>${basePrice.toFixed(2)}</div>
             <div className={style.p_dis}>-{discountValue.toFixed(2)}%</div>
             <div className={style.p_final_price}>Unit: ${finalPrice.toFixed(2)}</div>
        </div>
          ) :
        <div className={style.p_price_container}>
          <div className={style.p_final_price}>
            {hasValidPrice && hasValidDiscount
              ? `Unit: $${basePrice.toFixed(2)}`
              : "Price unavailable"}
          </div>
        </div>
        }
        <div className={style.quantityControls}>
          <Button
            size="small"
            shape="circle"
            icon={<MdRemove />}
            onClick={onDecrease}
            aria-label={`Decrease ${name} quantity`}
          />
          <span className={style.quantity} aria-live="polite">{quantity}</span>
          <Button
            size="small"
            shape="circle"
            icon={<MdAdd />}
            className={style.increaseButton}
            onClick={onIncrease}
            disabled={!canIncrease}
            aria-label={`Increase ${name} quantity`}
          />
          <Button
            type="text"
            danger
            size="small"
            icon={<MdDeleteOutline />}
            onClick={onRemove}
            aria-label={`Remove ${name} from cart`}
            title="Remove item"
          />
        </div>
        {lineTotal !== null && (
          <div className={style.lineTotal}>
            <span><b>Line Total:</b></span>
            <strong>${lineTotal.toFixed(2)}</strong>
          </div>
        )}
         </Col>
      </Row>        
        </div>
  )
}

export default BillItem