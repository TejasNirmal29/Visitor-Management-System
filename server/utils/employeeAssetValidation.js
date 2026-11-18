import ApiError from "./ApiError.js";

export const normalizeEmployeeAsset = (asset = {}) => {
  const serialNo = String(asset.serial_no ?? "").trim();
  const assetType = String(asset.asset_type || "laptop").trim().toLowerCase();
  if (!serialNo || serialNo.length > 100) {
    throw new ApiError(400, "Enter a valid serial number (up to 100 characters)");
  }
  if (!["laptop", "tablet", "other"].includes(assetType)) {
    throw new ApiError(400, "Select a valid asset type (laptop, tablet, or other)");
  }
  const details = {
    make: String(asset.make || "").trim(),
    model: String(asset.model || "").trim(),
    color: String(asset.color || "").trim(),
    notes: String(asset.notes || "").trim(),
  };
  if (
    details.make.length > 100 ||
    details.model.length > 100 ||
    details.color.length > 50 ||
    details.notes.length > 500
  ) {
    throw new ApiError(400, "Asset details exceed the allowed length");
  }
  return { ...details, serial_no: serialNo, asset_type: assetType };
};
