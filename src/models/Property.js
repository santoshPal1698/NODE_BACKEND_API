const mongoose = require("mongoose");

const priceSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true },
    unit: { type: String, required: true },
    displayPrice: { type: String, required: true },
    negotiable: { type: Boolean, default: false },
  },
  { _id: false }
);

const locationSchema = new mongoose.Schema(
  {
    state: { type: String, required: true },
    address: { type: String, required: true },
    locality: { type: String, required: true },
    city: { type: String, required: true },
  },
  { _id: false }
);

const sizeSchema = new mongoose.Schema(
  {
    area: { type: Number, required: true },
    areaUnit: { type: String, required: true },
    displaySize: { type: String, required: true },
  },
  { _id: false }
);

const imageSchema = new mongoose.Schema({
  public_id: { type: String, default: "" },
  url: { type: String, required: true },
  caption: { type: String, default: "" },
  isPrimary: { type: Boolean, default: false },
});

const avatarSchema = new mongoose.Schema(
  {
    url: { type: String, default: "" },
  },
  { _id: false }
);

const agentSchema = new mongoose.Schema({
  avatar: { type: avatarSchema, default: () => ({}) },
  name: { type: String, required: true },
  email: { type: String, default: "" },
  phone: { type: String, required: true },
  role: { type: String, default: "agent" },
});

const propertySchema = new mongoose.Schema({
  price: { type: priceSchema, required: true },
  location: { type: locationSchema, required: true },
  size: { type: sizeSchema, required: true },
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, trim: true },
  description: { type: String, default: "" },
  type: { type: String, required: true },
  subType: { type: String, default: "" },
  status: { type: String, required: true },
  label: { type: String, default: "" },
  bedrooms: { type: Number, default: 0 },
  bathrooms: { type: Number, default: 0 },
  balconies: { type: Number, default: 0 },
  parking: { type: Number, default: 0 },
  facing: { type: String, default: "" },
  furnishing: { type: String, default: "" },
  possessionStatus: { type: String, default: "" },
  amenities: { type: [String], default: [] },
  images: { type: [imageSchema], default: [] },
  agent: { type: agentSchema, required: true },
  views: { type: Number, default: 0 },
  inquiries: { type: Number, default: 0 },
  isFeatured: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  inventory: { type: [mongoose.Schema.Types.Mixed], default: [] },
}, {
  timestamps: true,
});

module.exports = mongoose.models.Property || mongoose.model("Property", propertySchema);
