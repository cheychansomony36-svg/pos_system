ALTER TABLE user
Add FOREIGN KEY (role_id) REFERENCES role(id);

ALTER TABLE product
Add FOREIGN KEY (category_id) REFERENCES category(id);

ALTER TABLE product_image
Add FOREIGN KEY (product_id) REFERENCES product(id);

ALTER TABLE `order`
Add FOREIGN KEY (customer_id) REFERENCES customer(id);

ALTER TABLE `order`
Add FOREIGN KEY (user_id) REFERENCES user(id);

ALTER TABLE `order_detail`
Add FOREIGN KEY (order_id) REFERENCES `order`(id);

ALTER TABLE `order_detail`
Add FOREIGN KEY (product_id) REFERENCES product(id);

ALTER TABLE `purchase`
Add FOREIGN KEY (supplier_id) REFERENCES supplier(id);

ALTER TABLE `purchase_product`
Add FOREIGN KEY (purchase_id) REFERENCES purchase(id);

ALTER TABLE `purchase_product`
Add FOREIGN KEY (product_id) REFERENCES product(id);

ALTER TABLE `expense`
ADD CONSTRAINT fk_expense_expense_type
FOREIGN KEY (expense_type_id) REFERENCES expense_type(id);