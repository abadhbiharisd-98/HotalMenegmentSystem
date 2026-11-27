-- ====================================================================
-- HOTEL MANAGEMENT SYSTEM - COMPLETE POSTGRESQL SCHEMA
-- Modules:
-- 1. Users and Admin
-- 2. Staff
-- 3. Room Types
-- 4. Rooms
-- 5. Guests
-- 6. Reservations
-- 7. Check-in and Check-out
-- 8. Payments
-- 9. Invoices
-- 10. Hotel Expenses
-- ====================================================================

-- Enable UUID extension if needed
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ====================================================================
-- 1. USERS & ADMIN MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'manager', 'receptionist', 'staff')),
    phone VARCHAR(25),
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- ====================================================================
-- 2. STAFF MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS staff (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    employee_id VARCHAR(50) UNIQUE,
    full_name VARCHAR(120),
    email VARCHAR(150),
    phone VARCHAR(25),
    address TEXT,
    gender VARCHAR(20) DEFAULT 'Male',
    date_of_birth DATE,
    department VARCHAR(80) NOT NULL,
    position VARCHAR(80) NOT NULL,
    designation VARCHAR(80),
    employment_type VARCHAR(40) DEFAULT 'Full-time',
    salary NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    hire_date DATE NOT NULL DEFAULT CURRENT_DATE,
    shift VARCHAR(30) DEFAULT 'morning' CHECK (shift IN ('morning', 'evening', 'night', 'rotational')),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'on_leave', 'terminated')),
    emergency_contact VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_staff_user ON staff(user_id);
CREATE INDEX IF NOT EXISTS idx_staff_dept ON staff(department);
CREATE INDEX IF NOT EXISTS idx_staff_employee_id ON staff(employee_id);
CREATE INDEX IF NOT EXISTS idx_staff_status ON staff(status);

-- ====================================================================
-- 2.1 STAFF ATTENDANCE MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS staff_attendance (
    id SERIAL PRIMARY KEY,
    staff_id INT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status VARCHAR(20) NOT NULL CHECK (status IN ('present', 'absent', 'half_day', 'on_leave')),
    check_in_time TIME,
    check_out_time TIME,
    late_minutes INT DEFAULT 0,
    is_late BOOLEAN DEFAULT FALSE,
    total_hours NUMERIC(4, 2) DEFAULT 0.00,
    remarks TEXT,
    recorded_by INT REFERENCES users(id) ON DELETE SET NULL,
    updated_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_staff_attendance_date UNIQUE(staff_id, attendance_date),
    CONSTRAINT check_times CHECK (check_out_time IS NULL OR check_in_time IS NULL OR check_out_time > check_in_time)
);

CREATE INDEX IF NOT EXISTS idx_attendance_date ON staff_attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_staff ON staff_attendance(staff_id);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON staff_attendance(status);

-- ====================================================================
-- 3. ROOM TYPES MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS room_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(80) UNIQUE NOT NULL,
    description TEXT,
    base_price NUMERIC(10, 2) NOT NULL CHECK (base_price >= 0),
    capacity INT NOT NULL DEFAULT 2 CHECK (capacity > 0),
    amenities JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ====================================================================
-- 4. ROOMS MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS rooms (
    id SERIAL PRIMARY KEY,
    room_number VARCHAR(20) UNIQUE NOT NULL,
    room_type_id INT NOT NULL REFERENCES room_types(id) ON DELETE RESTRICT,
    floor INT NOT NULL DEFAULT 1,
    status VARCHAR(30) NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'maintenance', 'cleaning')),
    price_per_night NUMERIC(10, 2) NOT NULL CHECK (price_per_night >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rooms_number ON rooms(room_number);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status);
CREATE INDEX IF NOT EXISTS idx_rooms_type ON rooms(room_type_id);

-- ====================================================================
-- 5. GUESTS MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS guests (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(60) NOT NULL,
    last_name VARCHAR(60) NOT NULL,
    email VARCHAR(150),
    phone VARCHAR(25) NOT NULL,
    id_type VARCHAR(50) DEFAULT 'Aadhar Card' CHECK (id_type IN ('Passport', 'Driving License', 'Aadhar Card', 'National ID', 'Other')),
    id_number VARCHAR(100) NOT NULL,
    address TEXT,
    nationality VARCHAR(60) DEFAULT 'Indian',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_guests_phone ON guests(phone);
CREATE INDEX IF NOT EXISTS idx_guests_email ON guests(email);

-- ====================================================================
-- 6. RESERVATIONS MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS reservations (
    id SERIAL PRIMARY KEY,
    guest_id INT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
    room_id INT NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
    check_in_date DATE NOT NULL,
    check_out_date DATE NOT NULL,
    number_of_guests INT NOT NULL DEFAULT 1 CHECK (number_of_guests > 0),
    status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
    total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    special_requests TEXT,
    created_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT check_dates CHECK (check_out_date > check_in_date)
);

CREATE INDEX IF NOT EXISTS idx_reservations_dates ON reservations(check_in_date, check_out_date);
CREATE INDEX IF NOT EXISTS idx_reservations_guest ON reservations(guest_id);
CREATE INDEX IF NOT EXISTS idx_reservations_room ON reservations(room_id);
CREATE INDEX IF NOT EXISTS idx_reservations_status ON reservations(status);

-- ====================================================================
-- 7. CHECK-IN AND CHECK-OUT MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS check_in_out (
    id SERIAL PRIMARY KEY,
    reservation_id INT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
    guest_id INT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
    room_id INT NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
    actual_check_in TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    actual_check_out TIMESTAMP WITH TIME ZONE,
    room_key_status VARCHAR(30) DEFAULT 'issued' CHECK (room_key_status IN ('issued', 'returned', 'lost')),
    notes TEXT,
    handled_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_check_res ON check_in_out(reservation_id);

-- ====================================================================
-- 8. PAYMENTS MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    reservation_id INT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(40) NOT NULL CHECK (payment_method IN ('cash', 'credit_card', 'debit_card', 'upi', 'bank_transfer')),
    payment_status VARCHAR(30) NOT NULL DEFAULT 'completed' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
    transaction_id VARCHAR(120),
    payment_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    recorded_by INT REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_payments_res ON payments(reservation_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(payment_status);

-- ====================================================================
-- 9. INVOICES MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    reservation_id INT UNIQUE NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    subtotal NUMERIC(10, 2) NOT NULL CHECK (subtotal >= 0),
    tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
    payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
    invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_invoices_number ON invoices(invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(payment_status);

-- ====================================================================
-- 10. HOTEL EXPENSES MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS expenses (
    id SERIAL PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL CHECK (category IN ('utilities', 'maintenance', 'supplies', 'food_beverage', 'salaries', 'other')),
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(40) DEFAULT 'cash',
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT,
    recorded_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);

-- ====================================================================
-- SEED INITIAL DATA (Room types & Default Admin if empty)
-- ====================================================================
INSERT INTO room_types (name, description, base_price, capacity, amenities)
VALUES
    ('Single Standard', 'Comfortable single room with essential amenities', 1200.00, 1, '["Free Wi-Fi", "Air Conditioning", "TV", "Room Service"]'::jsonb),
    ('Double Deluxe', 'Spacious double bed room with premium city view', 2200.00, 2, '["Free Wi-Fi", "Air Conditioning", "Smart TV", "Mini Fridge", "Balcony"]'::jsonb),
    ('Executive Suite', 'Luxury suite with king-size bed and living area', 4500.00, 3, '["Free Wi-Fi", "Jacuzzi", "King Bed", "Mini Bar", "Complimentary Breakfast"]'::jsonb),
    ('Family Suite', 'Two interconnected bedrooms suitable for families', 5500.00, 4, '["Free Wi-Fi", "2 Bathrooms", "Living Room", "Dining Area", "Kitchenette"]'::jsonb)
ON CONFLICT (name) DO NOTHING;

-- Initial Rooms
INSERT INTO rooms (room_number, room_type_id, floor, status, price_per_night)
SELECT '101', 1, 1, 'available', 1200.00 WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE room_number = '101');
INSERT INTO rooms (room_number, room_type_id, floor, status, price_per_night)
SELECT '102', 1, 1, 'available', 1200.00 WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE room_number = '102');
INSERT INTO rooms (room_number, room_type_id, floor, status, price_per_night)
SELECT '201', 2, 2, 'available', 2200.00 WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE room_number = '201');
INSERT INTO rooms (room_number, room_type_id, floor, status, price_per_night)
SELECT '202', 2, 2, 'available', 2200.00 WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE room_number = '202');
INSERT INTO rooms (room_number, room_type_id, floor, status, price_per_night)
SELECT '301', 3, 3, 'available', 4500.00 WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE room_number = '301');

-- ====================================================================
-- 11. STAFF PAYROLL & SALARY MANAGEMENT MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS staff_payroll (
    id SERIAL PRIMARY KEY,
    staff_id INT NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
    payroll_month INT NOT NULL CHECK (payroll_month BETWEEN 1 AND 12),
    payroll_year INT NOT NULL CHECK (payroll_year >= 2020),
    total_month_days INT NOT NULL DEFAULT 30 CHECK (total_month_days > 0),
    payable_days NUMERIC(4, 1) NOT NULL DEFAULT 0.0 CHECK (payable_days >= 0),
    present_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (present_days >= 0),
    absent_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (absent_days >= 0),
    half_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (half_days >= 0),
    paid_leave_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (paid_leave_days >= 0),
    unpaid_leave_days NUMERIC(4, 1) DEFAULT 0.0 CHECK (unpaid_leave_days >= 0),
    overtime_hours NUMERIC(6, 2) DEFAULT 0.00 CHECK (overtime_hours >= 0),
    
    basic_salary NUMERIC(10, 2) NOT NULL CHECK (basic_salary >= 0),
    per_day_salary NUMERIC(10, 2) NOT NULL CHECK (per_day_salary >= 0),
    allowances NUMERIC(10, 2) DEFAULT 0.00 CHECK (allowances >= 0),
    bonus NUMERIC(10, 2) DEFAULT 0.00 CHECK (bonus >= 0),
    overtime_pay NUMERIC(10, 2) DEFAULT 0.00 CHECK (overtime_pay >= 0),
    incentives NUMERIC(10, 2) DEFAULT 0.00 CHECK (incentives >= 0),
    gross_salary NUMERIC(10, 2) NOT NULL CHECK (gross_salary >= 0),
    
    absence_deduction NUMERIC(10, 2) DEFAULT 0.00 CHECK (absence_deduction >= 0),
    tax_deduction NUMERIC(10, 2) DEFAULT 0.00 CHECK (tax_deduction >= 0),
    other_deductions NUMERIC(10, 2) DEFAULT 0.00 CHECK (other_deductions >= 0),
    advance_deduction NUMERIC(10, 2) DEFAULT 0.00 CHECK (advance_deduction >= 0),
    total_deductions NUMERIC(10, 2) DEFAULT 0.00 CHECK (total_deductions >= 0),
    
    net_salary NUMERIC(10, 2) NOT NULL CHECK (net_salary >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'paid', 'partially_paid', 'cancelled')),
    payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid')),
    total_paid NUMERIC(10, 2) DEFAULT 0.00 CHECK (total_paid >= 0),
    remaining_balance NUMERIC(10, 2) DEFAULT 0.00 CHECK (remaining_balance >= 0),
    payslip_number VARCHAR(60) UNIQUE NOT NULL,
    notes TEXT,
    generated_by INT REFERENCES users(id) ON DELETE SET NULL,
    approved_by INT REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_staff_payroll_month UNIQUE (staff_id, payroll_month, payroll_year)
);

CREATE INDEX IF NOT EXISTS idx_staff_payroll_staff ON staff_payroll(staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_payroll_month_year ON staff_payroll(payroll_month, payroll_year);
CREATE INDEX IF NOT EXISTS idx_staff_payroll_status ON staff_payroll(status);
CREATE INDEX IF NOT EXISTS idx_staff_payroll_payment_status ON staff_payroll(payment_status);
CREATE INDEX IF NOT EXISTS idx_staff_payroll_payslip ON staff_payroll(payslip_number);

CREATE TABLE IF NOT EXISTS payroll_payments (
    id SERIAL PRIMARY KEY,
    payroll_id INT NOT NULL REFERENCES staff_payroll(id) ON DELETE RESTRICT,
    staff_id INT NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(40) NOT NULL CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'cheque')),
    payment_status VARCHAR(30) NOT NULL DEFAULT 'completed' CHECK (payment_status IN ('completed', 'failed', 'refunded')),
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    transaction_reference VARCHAR(120),
    remarks TEXT,
    paid_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payroll_payments_payroll ON payroll_payments(payroll_id);
CREATE INDEX IF NOT EXISTS idx_payroll_payments_staff ON payroll_payments(staff_id);
CREATE INDEX IF NOT EXISTS idx_payroll_payments_date ON payroll_payments(payment_date);

CREATE TABLE IF NOT EXISTS payroll_adjustments (
    id SERIAL PRIMARY KEY,
    payroll_id INT NOT NULL REFERENCES staff_payroll(id) ON DELETE RESTRICT,
    adjustment_type VARCHAR(30) NOT NULL CHECK (adjustment_type IN ('addition', 'deduction')),
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    reason TEXT NOT NULL,
    authorized_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payroll_adj_payroll ON payroll_adjustments(payroll_id);

-- ====================================================================
-- 12. ITEM CATEGORIES MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS item_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(80) UNIQUE NOT NULL,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_item_categories_name ON item_categories(name);
CREATE INDEX IF NOT EXISTS idx_item_categories_status ON item_categories(status);

-- ====================================================================
-- 13. HOTEL ITEMS MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS hotel_items (
    id SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES item_categories(id) ON DELETE RESTRICT,
    name VARCHAR(120) NOT NULL,
    sku VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    purchase_price NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (purchase_price >= 0),
    selling_price NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (selling_price >= 0),
    current_stock INT NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
    min_stock_level INT NOT NULL DEFAULT 5 CHECK (min_stock_level >= 0),
    unit VARCHAR(30) NOT NULL DEFAULT 'piece' CHECK (unit IN ('piece', 'packet', 'kg', 'litre', 'bottle', 'box', 'set', 'portion')),
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_hotel_items_category ON hotel_items(category_id);
CREATE INDEX IF NOT EXISTS idx_hotel_items_sku ON hotel_items(sku);
CREATE INDEX IF NOT EXISTS idx_hotel_items_status ON hotel_items(status);
CREATE INDEX IF NOT EXISTS idx_hotel_items_stock ON hotel_items(current_stock);

-- ====================================================================
-- 14. HOTEL SERVICES MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS hotel_services (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) UNIQUE NOT NULL,
    description TEXT,
    service_price NUMERIC(10, 2) NOT NULL CHECK (service_price >= 0),
    tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_rate >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_hotel_services_name ON hotel_services(name);
CREATE INDEX IF NOT EXISTS idx_hotel_services_status ON hotel_services(status);

-- ====================================================================
-- 15. INVENTORY MOVEMENTS MODULE
-- ====================================================================
CREATE TABLE IF NOT EXISTS inventory_movements (
    id SERIAL PRIMARY KEY,
    item_id INT NOT NULL REFERENCES hotel_items(id) ON DELETE RESTRICT,
    movement_type VARCHAR(30) NOT NULL CHECK (movement_type IN ('purchase_in', 'issue_out', 'adjustment_add', 'adjustment_sub', 'guest_billing')),
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10, 2) DEFAULT 0.00 CHECK (unit_price >= 0),
    previous_stock INT NOT NULL CHECK (previous_stock >= 0),
    new_stock INT NOT NULL CHECK (new_stock >= 0),
    reference_no VARCHAR(100),
    reason TEXT,
    authorized_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON inventory_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_type ON inventory_movements(movement_type);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_date ON inventory_movements(created_at);

-- ====================================================================
-- 16. INVOICE LINE ITEMS MODULE (GUEST BILLING INTEGRATION)
-- ====================================================================
CREATE TABLE IF NOT EXISTS invoice_items (
    id SERIAL PRIMARY KEY,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('item', 'service', 'room_charge')),
    item_id INT REFERENCES hotel_items(id) ON DELETE SET NULL,
    service_id INT REFERENCES hotel_services(id) ON DELETE SET NULL,
    name VARCHAR(150) NOT NULL,
    quantity NUMERIC(10, 2) NOT NULL DEFAULT 1.0 CHECK (quantity > 0),
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_rate >= 0),
    tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
    subtotal NUMERIC(10, 2) NOT NULL CHECK (subtotal >= 0),
    total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
    is_stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_item ON invoice_items(item_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_service ON invoice_items(service_id);


