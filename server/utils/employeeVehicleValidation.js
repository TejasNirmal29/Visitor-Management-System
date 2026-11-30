import ApiError from "./ApiError.js";

// Indian registrations: standard plates, BH series, temporary (TEMP/TR/TMP), and diplomatic (CD/CC/UN).
// Spaces and hyphens are accepted between blocks and normalized before persistence.
const INDIAN_REGISTRATION_PATTERN = /^(?:[A-Z]{2}[\s\-]*(?:\d{1,2}[\s\-]*)?(?:TEMP|TR|TMP|[A-Z]{0,3})[\s\-]*\d{1,4}[A-Z]?|\d{2}[\s\-]*BH[\s\-]*\d{4}[\s\-]*[A-Z]{1,2}|\d{1,3}[\s\-]*(?:CD|CC|UN)[\s\-]*\d{1,4})$/i;

export const normalizeEmployeeVehicle = (vehicle = {}) => {
  const rawNumber = String(vehicle.vehicle_number ?? "").trim().toUpperCase();
  if (!rawNumber || rawNumber.length > 64 || !INDIAN_REGISTRATION_PATTERN.test(rawNumber)) {
    throw new ApiError(400, "Enter a valid Indian vehicle registration number, for example KA01AB1234 or DL-01-TEMP-1234");
  }
  const vehicleNumber = rawNumber.replace(/[\s\-_.]+/g, "");
  const vehicleType = String(vehicle.vehicle_type || "car").trim().toLowerCase();
  if (!['car', 'motorcycle', 'scooter', 'van', 'truck', 'other'].includes(vehicleType)) {
    throw new ApiError(400, "Select a valid vehicle type");
  }
  const details = {
    make: String(vehicle.make || '').trim(),
    model: String(vehicle.model || '').trim(),
    color: String(vehicle.color || '').trim(),
    notes: String(vehicle.notes || '').trim(),
  };
  if (details.make.length > 100 || details.model.length > 100 || details.color.length > 50 || details.notes.length > 500) {
    throw new ApiError(400, "Vehicle details exceed the allowed length");
  }
  return { ...details, vehicle_number: vehicleNumber, vehicle_type: vehicleType };
};

export const employeeVehicleNumberPattern = INDIAN_REGISTRATION_PATTERN;
