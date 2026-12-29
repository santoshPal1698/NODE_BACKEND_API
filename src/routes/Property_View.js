const express = require("express");
const mongoose = require("mongoose");
const Property = require("../models/Property");
const checkAuth = require("../middleware/auth");
const authrizeRoles = require("../middleware/rolesMiddleware");

const router = express.Router();


router.get("/get-properties", (req, res) => {
  res.send("My Properties get Route is Activated")
});

const propertyFields = [
  "price",
  "location",
  "size",
  "title",
  "slug",
  "description",
  "type",
  "subType",
  "status",
  "label",
  "bedrooms",
  "bathrooms",
  "balconies",
  "parking",
  "facing",
  "furnishing",
  "possessionStatus",
  "amenities",
  "images",
  "agent",
  "views",
  "inquiries",
  "isFeatured",
  "isActive",
  "inventory",
];

const sortableFields = {
  title: "title",
  type: "type",
  status: "status",
  createdAt: "createdAt",
  views: "views",
  isFeatured: "isFeatured",
  "price.amount": "price.amount",
  "size.area": "size.area",
};

function pickPropertyFields(source) {
  return propertyFields.reduce((fields, field) => {
    if (source[field] !== undefined) {
      fields[field] = source[field];
    }
    return fields;
  }, {});
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function createFilter(query, searchText) {
  const filter = {};
  const search = searchText || query.search;

  if (search) {
    const expression = new RegExp(escapeRegex(String(search).trim()), "i");
    filter.$or = [
      { title: expression },
      { slug: expression },
      { type: expression },
      { subType: expression },
      { status: expression },
      { label: expression },
      { "location.state": expression },
      { "location.address": expression },
      { "location.locality": expression },
      { "location.city": expression },
      { amenities: expression },
      { "agent.name": expression },
      { "agent.phone": expression },
    ];
  }

  ["type", "status"].forEach((field) => {
    if (query[field]) {
      filter[field] = new RegExp(`^${escapeRegex(String(query[field]))}$`, "i");
    }
  });

  ["city", "state"].forEach((field) => {
    if (query[field]) {
      filter[`location.${field}`] = new RegExp(
        `^${escapeRegex(String(query[field]))}$`,
        "i"
      );
    }
  });

  ["bedrooms", "bathrooms"].forEach((field) => {
    if (query[field] !== undefined) {
      const value = Number(query[field]);
      if (!Number.isFinite(value)) {
        const error = new Error(`${field} must be a number`);
        error.status = 400;
        throw error;
      }
      filter[field] = value;
    }
  });

  if (query.isFeatured !== undefined) {
    if (query.isFeatured !== "true" && query.isFeatured !== "false") {
      const error = new Error("isFeatured must be true or false");
      error.status = 400;
      throw error;
    }
    filter.isFeatured = query.isFeatured === "true";
  }

  return filter;
}

function sendError(res, error, status = 500) {
  const clientError =
    error.name === "ValidationError" ||
    error.name === "CastError" ||
    error.name === "ObjectParameterError";
  res.status(clientError || error.status === 400 ? 400 : status).json({
    success: false,
    message: error.message,
  });
}

async function getProperties(req, res) {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 10);
    if (!Number.isInteger(page) || page < 1) {
      return res.status(400).json({
        success: false,
        message: "page must be a positive integer",
      });
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({
        success: false,
        message: "limit must be an integer between 1 and 100",
      });
    }

    const sortBy = req.query.sortBy || "createdAt";
    if (!Object.prototype.hasOwnProperty.call(sortableFields, sortBy)) {
      return res.status(400).json({
        success: false,
        message: `sortBy must be one of: ${Object.keys(sortableFields).join(", ")}`,
      });
    }

    const order = req.query.order || "desc";
    if (order !== "asc" && order !== "desc") {
      return res.status(400).json({
        success: false,
        message: "order must be asc or desc",
      });
    }

    const filter = createFilter(req.query, req.searchText);
    const sort = { [sortableFields[sortBy]]: order === "asc" ? 1 : -1 };
    const [total, properties] = await Promise.all([
      Property.countDocuments(filter),
      Property.find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return res.status(200).json({
      success: true,
      total,
      page,
      pages: Math.ceil(total / limit),
      count: properties.length,
      properties,
    });
  } catch (error) {
    return sendError(res, error);
  }
}

router.post("/properties", async (req, res) => {
  try {
    const property = new Property(pickPropertyFields(req.body));
    console.log("Creating property:", property);
    await property.save();
    return res.status(201).json(property);
  } catch (error) {
    return sendError(res, error, 400);
  }
});

router.get(["/properties", "/get-all-properties", "/properties-query"],
  // checkAuth,
  // authrizeRoles("ADMIN", "EMPLOYEE", "USER"),
  getProperties
);

router.get(["/properties-search/:key", "/properties/search/:key"],
  // checkAuth,
  (req, res, next) => {
    req.searchText = req.params.key;
    console.log(`Searching properties with key: ${req.searchText}`);
    next();
  },
  getProperties
);


router.get("/properties/:slugOrId", async (req, res) => {
  try {
    const slugOrId = req.params.slugOrId;
    const propertyFilter = mongoose.isValidObjectId(slugOrId)
      ? { _id: slugOrId }
      : { slug: slugOrId };
    const property = await Property.findOne(propertyFilter);
    if (!property) {
      console.log(`Property with slug or id ${slugOrId} not found`);
      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }

    const related = await Property.find({
      _id: { $ne: property._id },
      type: property.type,
      "location.city": property.location.city,
      isActive: { $ne: false },
    })
      .select("price location size title slug type images")
      .sort({ isFeatured: -1, createdAt: -1, _id: 1 })
      .limit(3)
      .lean();

    return res.status(200).json({
      success: true,
      property,
      related,
    });
  } catch (error) {
    return sendError(res, error);
  }
});


async function updateProperty(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property id",
      });
    }
    const updates = pickPropertyFields(req.body);
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one property field to update",
      });
    }

    const property = await Property.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }
    return res.status(200).json(property);
  } catch (error) {
    return sendError(res, error, 400);
  }
}

router.patch("/properties/:id", checkAuth, updateProperty);
router.put("/properties/:id", checkAuth, updateProperty);



router.delete("/properties/:id", checkAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property id",
      });
    }
    const property = await Property.findByIdAndDelete(req.params.id);
    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }
    return res.status(200).json(property);
  } catch (error) {
    return sendError(res, error);
  }
});

module.exports = router;
