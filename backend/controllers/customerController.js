
import CustomerProfile from '../models/CustomerProfile.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

// GET /api/customer/profile
export const getCustomerProfile = asyncHandler(async (req, res) => {
  const [profile, user] = await Promise.all([
    CustomerProfile.findOne({ user: req.user._id }),
    // req.user is already authenticated by protect middleware
    Promise.resolve(req.user),
  ]);

  res.json({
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

// PUT /api/customer/profile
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

  // Update User information
  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;

  await user.save();

  // Update Customer Profile information
  const updateData = {};

  if (dateOfBirth !== undefined) updateData.dateOfBirth = dateOfBirth;
  if (gender !== undefined) updateData.gender = gender;
  if (maritalStatus !== undefined) updateData.maritalStatus = maritalStatus;
  if (nationalId !== undefined) updateData.nationalId = nationalId;
  if (monthlyExpenses !== undefined) updateData.monthlyExpenses = Number(monthlyExpenses);
  if (existingDebts !== undefined) updateData.existingDebts = Number(existingDebts);

  if (address !== undefined) {
    for (const [key, value] of Object.entries(address)) {
      updateData[`address.${key}`] = value;
    }
  }

  if (employment !== undefined) {
    for (const [key, value] of Object.entries(employment)) {
      updateData[`employment.${key}`] =
        ['yearsEmployed', 'monthlyIncome'].includes(key) && value !== null
          ? Number(value)
          : value;
    }
  }

  const profile = await CustomerProfile.findOneAndUpdate(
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

  res.json({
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
