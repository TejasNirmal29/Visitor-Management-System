import ApiError from "./ApiError.js";

// Indian permanent registrations, including BH series. Spaces are accepted
// between registration blocks and normalized before persistence.
const INDIAN_REGISTRATION_PATTERN = /^(?:[A-Z]{2}\s?\d{1,2}\s?[A-Z]{0,3}\s?\d{1,4}|\d{2}\s?BH\s?\d{4}\s?[A-Z]{1,2})$/i;

export const normalizeEmployeeVehicle = (vehicle = {}) => {
  const vehicleNumber = String(vehicle.vehicle_number ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const vehicleType = String(vehicle.vehicle_type || "car").trim().toLowerCase();
  if (vehicleNumber.length > 64 || !INDIAN_REGISTRATION_PATTERN.test(vehicleNumber)) {
    throw new ApiError(400, "Enter a valid Indian vehicle registration number, for example KA01AB1234");
  }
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
  return { ...details, vehicle_number: vehicleNumber.replace(/\s/g, ""), vehicle_type: vehicleType };
};

export const employeeVehicleNumberPattern = INDIAN_REGISTRATION_PATTERN;
