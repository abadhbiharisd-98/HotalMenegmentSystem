const CheckInOut = require("../models/checkInOutModel");
const { sendSuccess, sendError } = require("../utils/response");

const VALID_KEY_STATUSES = ["issued", "returned", "lost"];
const VALID_PAYMENT_METHODS = ["cash", "credit_card", "debit_card", "upi", "bank_transfer"];

function parsePositiveInt(val) {
  if (val === undefined || val === null || val === "" || typeof val === "boolean") {
    return null;
  }
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) {
    return null;
  }
  const num = Number(str);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function parseValidDate(val, fieldName) {
  if (val === undefined || val === null || val === "") {
    return null;
  }
  if (typeof val !== "string" && !(val instanceof Date)) {
    const err = new Error(`${fieldName} must be a valid date/time string.`);
    err.statusCode = 400;
    throw err;
  }
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) {
    const err = new Error(`${fieldName} is not a valid date/time.`);
    err.statusCode = 400;
    throw err;
  }
  return parsed;
}

function validateKeyStatus(val, defaultStatus) {
  if (val === undefined || val === null || val === "") {
    return defaultStatus;
  }
  const normalized = String(val).trim().toLowerCase();
  if (!VALID_KEY_STATUSES.includes(normalized)) {
    const err = new Error(`Invalid roomKeyStatus '${val}'. Allowed values: ${VALID_KEY_STATUSES.join(", ")}.`);
    err.statusCode = 400;
    throw err;
  }
  return normalized;
}

function validatePaymentMethod(val) {
  if (val === undefined || val === null || val === "") {
    return "cash";
  }
  let norm = String(val).trim().toLowerCase();
  if (norm === "card" || norm === "credit card") norm = "credit_card";
  if (norm === "debit card") norm = "debit_card";
  if (norm === "bank transfer" || norm === "net banking" || norm === "neft") norm = "bank_transfer";

  if (!VALID_PAYMENT_METHODS.includes(norm)) {
    const err = new Error(`Invalid paymentMethod '${val}'. Allowed values: ${VALID_PAYMENT_METHODS.join(", ")}.`);
    err.statusCode = 400;
    throw err;
  }
  return norm;
}

/**
 * Check-in a guest into the hotel
 * Enforces transaction safety, room availability validation, double check-in prevention, and room occupancy update
 */
const performCheckIn = async (req, res, next) => {
  try {
    const { reservationId, roomKeyStatus, notes, checkInTime } = req.body;
    const parsedReservationId = parsePositiveInt(reservationId);
    if (!parsedReservationId) {
      return sendError(res, "reservationId must be a valid positive integer.", 400);
    }

    const validatedKeyStatus = validateKeyStatus(roomKeyStatus, "issued");
    const validatedCheckInTime = parseValidDate(checkInTime, "checkInTime");

    const checkInRecord = await CheckInOut.checkInTransaction({
      reservationId: parsedReservationId,
      roomKeyStatus: validatedKeyStatus,
      notes,
      handledBy: req.user ? req.user.id : null,
      checkInTime: validatedCheckInTime,
    });

    return sendSuccess(res, checkInRecord, "Guest checked in successfully. Room marked as Occupied.", 201);
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, err.message, err.statusCode);
    }
    next(err);
  }
};

/**
 * Check-out a guest from the hotel
 * Enforces prior check-in verification, settlement validation, completion of booking, and safe room release
 */
const performCheckOut = async (req, res, next) => {
  try {
    const {
      reservationId,
      checkInOutId,
      roomKeyStatus,
      notes,
      checkOutTime,
      settlePayment,
      paymentMethod,
      transactionId,
    } = req.body;

    const hasResId = reservationId !== undefined && reservationId !== null && reservationId !== "";
    const hasCioId = checkInOutId !== undefined && checkInOutId !== null && checkInOutId !== "";

    if (!hasResId && !hasCioId) {
      return sendError(res, "Either reservationId or checkInOutId is required for check-out.", 400);
    }

    const parsedReservationId = hasResId ? parsePositiveInt(reservationId) : null;
    if (hasResId && !parsedReservationId) {
      return sendError(res, "reservationId must be a valid positive integer.", 400);
    }

    const parsedCheckInOutId = hasCioId ? parsePositiveInt(checkInOutId) : null;
    if (hasCioId && !parsedCheckInOutId) {
      return sendError(res, "checkInOutId must be a valid positive integer.", 400);
    }

    const validatedKeyStatus = validateKeyStatus(roomKeyStatus, "returned");
    const validatedCheckOutTime = parseValidDate(checkOutTime, "checkOutTime");

    let validatedSettleAmount = null;
    let validatedMethod = "cash";
    if (settlePayment !== undefined && settlePayment !== null && settlePayment !== "") {
      if (typeof settlePayment === "boolean") {
        return sendError(res, "settlePayment must be a valid numeric amount.", 400);
      }
      const numSettle = Number(settlePayment);
      if (!Number.isFinite(numSettle)) {
        return sendError(res, "settlePayment must be a valid numeric amount.", 400);
      }
      if (numSettle < 0) {
        return sendError(res, "Settlement amount cannot be negative.", 400);
      }
      validatedSettleAmount = numSettle;
      if (numSettle > 0) {
        validatedMethod = validatePaymentMethod(paymentMethod);
      }
    }

    const checkOutRecord = await CheckInOut.checkOutTransaction({
      reservationId: parsedReservationId,
      checkInOutId: parsedCheckInOutId,
      roomKeyStatus: validatedKeyStatus,
      notes,
      handledBy: req.user ? req.user.id : null,
      checkOutTime: validatedCheckOutTime,
      settlePayment: validatedSettleAmount,
      paymentMethod: validatedMethod,
      transactionId,
    });

    return sendSuccess(res, checkOutRecord, "Guest checked out successfully. Room released to Available.", 200);
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, err.message, err.statusCode);
    }
    next(err);
  }
};

/**
 * Walk-in guest check-in (creates/uses guest + confirmed reservation + check-in atomically)
 */
const performWalkInCheckIn = async (req, res, next) => {
  try {
    const {
      guestId,
      guest,
      roomId,
      checkOutDate,
      numberOfGuests,
      roomKeyStatus,
      notes,
      specialRequests,
      advanceAmount,
      paymentMethod,
      checkInTime,
    } = req.body;

    const parsedRoomId = parsePositiveInt(roomId);
    if (!parsedRoomId) {
      return sendError(res, "roomId must be a valid positive integer.", 400);
    }

    let parsedGuestId = null;
    if (guestId !== undefined && guestId !== null && guestId !== "") {
      parsedGuestId = parsePositiveInt(guestId);
      if (!parsedGuestId) {
        return sendError(res, "guestId must be a valid positive integer.", 400);
      }
    } else if (!guest || typeof guest !== "object") {
      return sendError(res, "Either guestId or guest registration details are required.", 400);
    }

    parseValidDate(checkOutDate, "checkOutDate");
    if (!checkOutDate) {
      return sendError(res, "checkOutDate is required for walk-in check-in.", 400);
    }

    const validatedKeyStatus = validateKeyStatus(roomKeyStatus, "issued");
    const validatedCheckInTime = parseValidDate(checkInTime, "checkInTime");

    let validatedAdvance = 0;
    let validatedMethod = "cash";
    if (advanceAmount !== undefined && advanceAmount !== null && advanceAmount !== "") {
      if (typeof advanceAmount === "boolean" || !Number.isFinite(Number(advanceAmount))) {
        return sendError(res, "advanceAmount must be a valid numeric amount.", 400);
      }
      validatedAdvance = Number(advanceAmount);
      if (validatedAdvance < 0) {
        return sendError(res, "Advance amount cannot be negative.", 400);
      }
      if (validatedAdvance > 0) {
        validatedMethod = validatePaymentMethod(paymentMethod);
      }
    }

    const walkInRecord = await CheckInOut.walkInCheckInTransaction({
      guestId: parsedGuestId,
      guest,
      roomId: parsedRoomId,
      checkOutDate,
      numberOfGuests,
      roomKeyStatus: validatedKeyStatus,
      notes,
      specialRequests,
      advanceAmount: validatedAdvance,
      paymentMethod: validatedMethod,
      handledBy: req.user ? req.user.id : null,
      checkInTime: validatedCheckInTime,
    });

    return sendSuccess(res, walkInRecord, "Walk-in guest checked in successfully. Room marked as Occupied.", 201);
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, err.message, err.statusCode);
    }
    next(err);
  }
};

/**
 * Retrieve authoritative itemized billing folio for a reservation
 */
const getFolioSummary = async (req, res, next) => {
  try {
    const parsedReservationId = parsePositiveInt(req.params.reservationId);
    if (!parsedReservationId) {
      return sendError(res, "reservationId parameter must be a valid positive integer.", 400);
    }
    const folio = await CheckInOut.getReservationFolio(parsedReservationId);
    if (!folio) {
      return sendError(res, "Reservation folio not found.", 404);
    }
    return sendSuccess(res, folio, "Reservation folio retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Retrieve currently checked-in guests (active stays)
 */
const getActiveStays = async (req, res, next) => {
  try {
    const { search, roomId } = req.query;
    let parsedRoomId = null;
    if (roomId !== undefined && roomId !== null && roomId !== "") {
      parsedRoomId = parsePositiveInt(roomId);
      if (!parsedRoomId) {
        return sendError(res, "roomId query parameter must be a valid positive integer.", 400);
      }
    }

    const stays = await CheckInOut.getActiveStays({ search, roomId: parsedRoomId });
    return sendSuccess(res, stays, "Active in-house stays retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Retrieve reservations eligible for check-in
 */
const getEligibleReservations = async (req, res, next) => {
  try {
    const { search } = req.query;
    const reservations = await CheckInOut.getEligibleReservations({ search });
    return sendSuccess(res, reservations, "Eligible reservations retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Retrieve stay history (active and completed)
 */
const getHistory = async (req, res, next) => {
  try {
    const { search, status, startDate, endDate, limit } = req.query;
    if (startDate) parseValidDate(startDate, "startDate");
    if (endDate) parseValidDate(endDate, "endDate");

    const history = await CheckInOut.getHistory({ search, status, startDate, endDate, limit });
    return sendSuccess(res, history, "Check-in/out history retrieved successfully.");
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, err.message, err.statusCode);
    }
    next(err);
  }
};

/**
 * Retrieve live summary metrics
 */
const getSummaryMetrics = async (req, res, next) => {
  try {
    const metrics = await CheckInOut.getSummaryMetrics();
    return sendSuccess(res, metrics, "Summary metrics retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

/**
 * Retrieve check-in status for a single reservation
 */
const getCheckInStatus = async (req, res, next) => {
  try {
    const parsedReservationId = parsePositiveInt(req.params.reservationId);
    if (!parsedReservationId) {
      return sendError(res, "reservationId parameter must be a valid positive integer.", 400);
    }

    const status = await CheckInOut.getByReservationId(parsedReservationId);
    if (!status) {
      return sendError(res, "Check-in record not found for this reservation.", 404);
    }
    return sendSuccess(res, status, "Check-in record retrieved successfully.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  performCheckIn,
  performCheckOut,
  performWalkInCheckIn,
  getFolioSummary,
  getActiveStays,
  getEligibleReservations,
  getHistory,
  getSummaryMetrics,
  getCheckInStatus,
};
