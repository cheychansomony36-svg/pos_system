-- Create the two requested accounts when they do not exist
INSERT IGNORE INTO `user` (`role_id`, `name`, `username`, `password`, `is_active`, `create_by`) VALUES
(1, 'Admin Mony', 'adminmony@gmail.com', '$2b$10$lnNJaVqtkvAF0xJ956b51etLpsV5araQixHT84vg9A9VjNMBlzmGa', 1, 'system'),
(4, 'POV Cashier', 'pov@gmail.com', '$2b$10$52.hzJwyew62avvo1eo9V.BQGjiPsN41ftI/gobQuxQDSjJ.xWluW', 1, 'system');

-- Assign existing accounts to the requested roles and keep them active
UPDATE `user`
SET `role_id` = 1,
    `name` = 'Admin Mony',
    `password` = '$2b$10$lnNJaVqtkvAF0xJ956b51etLpsV5araQixHT84vg9A9VjNMBlzmGa',
    `is_active` = 1
WHERE `username` = 'adminmony@gmail.com';

UPDATE `user`
SET `role_id` = 4,
    `name` = 'POV Cashier',
    `password` = '$2b$10$52.hzJwyew62avvo1eo9V.BQGjiPsN41ftI/gobQuxQDSjJ.xWluW',
    `is_active` = 1
WHERE `username` = 'pov@gmail.com';
