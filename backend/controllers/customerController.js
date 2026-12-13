
import Customer from '../models/User.js';
import CustomerProfile from '../models/CustomerProfile.js';
import asyncHandler from '../utils/asyncHandler.js';

// POST /api/customers/register
export const registerCustomer = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !name.trim() ||
    !email.trim() ||
    password.length < 8
  ) {
    return res.status(400).json({
      success: false,
      message: 'Valid name, email and password of at least 8 characters are required',
    });
  }

  const normalizedEmail = email.toLowerCase().trim();

  const existingUser = await Customer.findOne({
    email: normalizedEmail,
  });

  if (existingUser) {
    return res.status(409).json({
      success: false,
      message: 'Email already registered',
    });
  }

  // User.js pre-save middleware hashes the password automatically.
  const user = await Customer.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    role: 'customer',
  });

  await CustomerProfile.create({
    user: user._id,
  });

  return res.status(201).json({
    success: true,
    message: 'Customer registered successfully',
    data: {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
      },
    },
  });
});

// GET /api/customers/profile
export const getCustomerProfile = asyncHandler(async (req, res) => {
  const user = req.user;

  const profile = await CustomerProfile.findOne({
    user: user._id,
  });

  return res.status(200).json({
    success: true,
    data: {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
      profile,
    },
  });
});

// PUT /api/customers/profile
export const updateCustomerProfile = asyncHandler(async (req, res) => {
  const {
    name,
    phone,
    dateOfBirth,
    gender,
    maritalStatus,
    nationalId,
    monthlyExpenses,
    existingDebts,
    address,
    employment,
  } = req.body;

  const user = req.user;

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;

  if (name !== undefined || phone !== undefined) {
    await user.save();
  }

  const updateData = {};

  if (dateOfBirth !== undefined) updateData.dateOfBirth = dateOfBirth;
  if (gender !== undefined) updateData.gender = gender;
  if (maritalStatus !== undefined) updateData.maritalStatus = maritalStatus;
  if (nationalId !== undefined) updateData.nationalId = nationalId;

  if (monthlyExpenses !== undefined) {
    updateData.monthlyExpenses = Number(monthlyExpenses);
  }

  if (existingDebts !== undefined) {
    updateData.existingDebts = Number(existingDebts);
  }

  if (address !== undefined && address !== null) {
    for (const [key, value] of Object.entries(address)) {
      updateData[`address.${key}`] = value;
    }
  }

  if (employment !== undefined && employment !== null) {
    for (const [key, value] of Object.entries(employment)) {
      updateData[`employment.${key}`] =
        ['yearsEmployed', 'monthlyIncome'].includes(key) && value !== null
          ? Number(value)
          : value;
    }
  }

  let profile = await CustomerProfile.findOne({
    user: user._id,
  });

  if (Object.keys(updateData).length > 0) {
    profile = await CustomerProfile.findOneAndUpdate(
      { user: user._id },
      {
        $set: updateData,
        $setOnInsert: { user: user._id },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );
  }

  return res.status(200).json({
    success: true,
    message: 'Customer profile updated successfully',
    data: {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
      profile,
    },
  });
});
