import { catchAsyncError } from "../../middleware/catchAsyncError.js";
import { errorResponse, successResponse } from "../../middleware/error.js";
import { getReadableOrderDetails } from "../../utils/transactionReport.js";

export const getOrderReport = catchAsyncError(async (req, res, next) => {
  const { ids, searchType } = req.body;

  if (!ids || !Array.isArray(ids) || !ids.length) {
    return errorResponse(res, "Please provide an array of IDs.", 400);
  }

  if (!["orderId", "paymentId"].includes(searchType)) {
    return errorResponse(
      res,
      "Invalid searchType. Must be 'orderId' or 'paymentId'.",
      400
    );
  }

  const results = await getReadableOrderDetails(ids, searchType);

  if (!results.length) {
    return errorResponse(
      res,
      `No records found for the given ${searchType}(s).`,
      404
    );
  }

  return successResponse(
    res,
    results,
    200,
    `Fetched ${results.length} ${searchType === "orderId" ? "order(s)" : "payment(s)"} successfully.`
  );
});
