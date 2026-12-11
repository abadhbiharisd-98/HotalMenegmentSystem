const { query } = require("../config/db");

const Settings = {
  async ensureDefaultRow() {
    const existing = await query("SELECT * FROM hotel_settings ORDER BY id ASC LIMIT 1;");
    if (existing.rows.length > 0) return existing.rows[0];

    const inserted = await query(
      `INSERT INTO hotel_settings (hotel_name) VALUES ('GITA DEVI HOTEL') RETURNING *;`
    );
    return inserted.rows[0];
  },

  async getSettings() {
    const row = await this.ensureDefaultRow();
    return row;
  },

  async updateSettings(data, userId = null) {
    const current = await this.ensureDefaultRow();

    const hotelName = (data.hotel_name ?? data.hotelName ?? current.hotel_name).trim();
    if (!hotelName) {
      throw new Error("Hotel name is required.");
    }

    const roomGst = parseFloat(data.default_room_gst_rate ?? data.defaultRoomGstRate ?? current.default_room_gst_rate);
    const serviceGst = parseFloat(data.default_service_gst_rate ?? data.defaultServiceGstRate ?? current.default_service_gst_rate);
    const itemGst = parseFloat(data.default_item_gst_rate ?? data.defaultItemGstRate ?? current.default_item_gst_rate);
    const lowStockThreshold = parseInt(data.low_stock_alert_threshold ?? data.lowStockAlertThreshold ?? current.low_stock_alert_threshold, 10);

    if (isNaN(roomGst) || roomGst < 0 || roomGst > 100) throw new Error("Default Room GST rate must be between 0% and 100%.");
    if (isNaN(serviceGst) || serviceGst < 0 || serviceGst > 100) throw new Error("Default Service GST rate must be between 0% and 100%.");
    if (isNaN(itemGst) || itemGst < 0 || itemGst > 100) throw new Error("Default Item GST rate must be between 0% and 100%.");
    if (isNaN(lowStockThreshold) || lowStockThreshold < 0) throw new Error("Low stock threshold cannot be negative.");

    const sql = `
      UPDATE hotel_settings
      SET
        hotel_name = $1,
        tagline = $2,
        email = $3,
        phone = $4,
        website = $5,
        address = $6,
        city = $7,
        state = $8,
        country = $9,
        pincode = $10,
        gst_number = $11,
        pan_number = $12,
        default_room_gst_rate = $13,
        default_service_gst_rate = $14,
        default_item_gst_rate = $15,
        currency_code = $16,
        currency_symbol = $17,
        check_in_time = $18,
        check_out_time = $19,
        invoice_prefix = $20,
        invoice_terms = $21,
        invoice_footer_note = $22,
        low_stock_alert_threshold = $23,
        enable_auto_gst = $24,
        enable_low_stock_alerts = $25,
        updated_by = $26,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $27
      RETURNING *;
    `;

    const res = await query(sql, [
      hotelName,
      (data.tagline ?? current.tagline ?? "").trim(),
      (data.email ?? current.email ?? "").trim(),
      (data.phone ?? current.phone ?? "").trim(),
      (data.website ?? current.website ?? "").trim(),
      (data.address ?? current.address ?? "").trim(),
      (data.city ?? current.city ?? "").trim(),
      (data.state ?? current.state ?? "").trim(),
      (data.country ?? current.country ?? "").trim(),
      (data.pincode ?? current.pincode ?? "").trim(),
      (data.gst_number ?? data.gstNumber ?? current.gst_number ?? "").trim().toUpperCase(),
      (data.pan_number ?? data.panNumber ?? current.pan_number ?? "").trim().toUpperCase(),
      roomGst,
      serviceGst,
      itemGst,
      (data.currency_code ?? data.currencyCode ?? current.currency_code ?? "INR").trim().toUpperCase(),
      (data.currency_symbol ?? data.currencySymbol ?? current.currency_symbol ?? "₹").trim(),
      (data.check_in_time ?? data.checkInTime ?? current.check_in_time ?? "14:00").trim(),
      (data.check_out_time ?? data.checkOutTime ?? current.check_out_time ?? "11:00").trim(),
      (data.invoice_prefix ?? data.invoicePrefix ?? current.invoice_prefix ?? "INV-").trim().toUpperCase(),
      data.invoice_terms ?? data.invoiceTerms ?? current.invoice_terms ?? "",
      data.invoice_footer_note ?? data.invoiceFooterNote ?? current.invoice_footer_note ?? "",
      lowStockThreshold,
      Boolean(data.enable_auto_gst ?? data.enableAutoGst ?? current.enable_auto_gst),
      Boolean(data.enable_low_stock_alerts ?? data.enableLowStockAlerts ?? current.enable_low_stock_alerts),
      userId || current.updated_by || null,
      current.id,
    ]);

    return res.rows[0];
  },
};

module.exports = Settings;
