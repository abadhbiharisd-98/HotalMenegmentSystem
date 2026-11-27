require('dotenv').config({ path: __dirname + '/../.env' });
const { pool } = require('../config/db');

async function migrate() {
  console.log('--- Creating staff_attendance Table in PostgreSQL ---');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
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
    `);

    await client.query('COMMIT');
    console.log('✅ staff_attendance table created successfully with constraints and indexes.');

    const cols = await client.query(`
      SELECT column_name, data_type, is_nullable, column_default 
      FROM information_schema.columns 
      WHERE table_name = 'staff_attendance' 
      ORDER BY ordinal_position;
    `);
    console.table(cols.rows);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
