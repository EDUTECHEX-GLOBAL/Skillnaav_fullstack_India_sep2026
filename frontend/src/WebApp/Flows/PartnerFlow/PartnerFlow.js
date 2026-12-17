import React, { useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { useNavigate, Link } from "react-router-dom";
import axios from "../../../api/axiosInstance";
import partner2Image from "../../../assets-webapp/partner2_img.jpg";
import { validateEmail } from "../../../utils/validators";

// Validation schema for Formik using the shared email validator
const validationSchema = Yup.object({
  email: Yup.string().test("valid-email", function (value) {
    const err = validateEmail(value);
    if (err) {
      return this.createError({ message: err });
    }
    return true;
  }),
});

const PartnerFlow = () => {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);

  // Handle Get Started submission (button click or Enter key)
  const handleSubmit = async (values, { setSubmitting, setFieldError }) => {
    setServerError("");
    setAlreadyRegistered(false);

    const cleanedEmail = (values.email || "").trim().toLowerCase();
    const validationErr = validateEmail(cleanedEmail);
    if (validationErr) {
      setFieldError("email", validationErr);
      setSubmitting(false);
      return;
    }

    try {
      const response = await axios.post("/api/partners/check-email", {
        email: cleanedEmail,
      });

      if (response.data?.exists) {
        setServerError(
          response.data.message || "Email already registered. Please log in."
        );
        setAlreadyRegistered(true);
        return;
      }

      navigate("/partner-create-account", { state: { email: cleanedEmail } });
    } catch (error) {
      const status = error.response?.status;
      const msg = error.response?.data?.message;
      if (status === 400 && msg) {
        setFieldError("email", msg);
      } else {
        setServerError(msg || "Unable to verify email. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col xl:flex-row font-poppins bg-white">
      {/* Left Section (Image) - Hidden on mobile/tablet, visible on desktop */}
      <div className="hidden xl:flex xl:w-1/2 items-center justify-center bg-gray-50">
        <img
          src={partner2Image}
          alt="Create Account"
          className="w-full h-full object-contain max-w-[830px] max-h-[900px] p-6 ml-6 shadow-lg"
        />
      </div>

      <div className="flex flex-col items-center justify-center px-4 py-8 sm:p-8 w-full xl:w-1/2 bg-white flex-1 min-h-screen">
        <div className="w-full max-w-md flex flex-col justify-center">
          <h1 className="text-3xl font-extrabold mb-4 text-center text-gray-800">
            Dear Partner, Welcome!
          </h1>
          <h2 className="text-lg font-medium mb-6 text-center text-gray-600">
            Please sign in to your account
          </h2>

          {serverError && (
            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-sm flex flex-col gap-1.5">
              <div>{serverError}</div>
              {alreadyRegistered && (
                <Link
                  to="/partner/login"
                  className="inline-block font-semibold text-teal-600 hover:underline"
                >
                  Go to Login &rarr;
                </Link>
              )}
            </div>
          )}

          <Formik
            initialValues={{ email: "" }}
            validationSchema={validationSchema}
            onSubmit={handleSubmit}
          >
            {({ isSubmitting, errors, touched, handleChange, setFieldError }) => (
              <Form noValidate>
                <div className="mb-4">
                  <Field name="email">
                    {({ field }) => (
                      <input
                        {...field}
                        type="email"
                        name="email"
                        placeholder="Email"
                        autoComplete="email"
                        onChange={(e) => {
                          handleChange(e);
                          if (serverError) {
                            setServerError("");
                            setAlreadyRegistered(false);
                          }
                          if (errors.email) {
                            const nextErr = validateEmail(e.target.value);
                            setFieldError("email", nextErr || undefined);
                          }
                        }}
                        className={`w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                          touched.email && errors.email
                            ? "border-red-400 bg-red-50/30"
                            : "border-gray-300"
                        }`}
                      />
                    )}
                  </Field>
                  <ErrorMessage
                    name="email"
                    component="div"
                    className="text-red-500 text-sm mt-1"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-teal-500 text-white p-3 rounded-lg hover:bg-blue-600 disabled:bg-teal-300 transition-colors mb-4"
                >
                  {isSubmitting ? "Checking..." : "Get Started"}
                </button>
              </Form>
            )}
          </Formik>

          <div className="flex items-center my-4">
            <hr className="w-full border-t border-gray-300" />
            <span className="px-3 text-gray-500">OR</span>
            <hr className="w-full border-t border-gray-300" />
          </div>
          {/* <button className="w-full bg-white text-gray-800 p-3 rounded-lg border border-gray-300 hover:bg-gray-100 mb-4 flex items-center justify-center">
            <span className="mr-2">
              <img src={googleIcon} alt="Google" className="h-5 w-5" />
            </span>
            <span className="font-poppins font-semibold text-base leading-6">
              Sign Up with Google
            </span>
          </button>
          <button className="w-full bg-white text-gray-800 p-3 rounded-lg border border-gray-300 hover:bg-gray-100 mb-4 flex items-center justify-center">
            <span className="mr-2">
              <img src={facebookIcon} alt="Facebook" className="h-5 w-5" />
            </span>
            <span className="font-poppins font-semibold text-base leading-6">
              Sign Up with Facebook
            </span>
          </button>
          <button className="w-full bg-white text-gray-800 p-3 rounded-lg border border-gray-300 hover:bg-gray-100 mb-4 flex items-center justify-center">
            <span className="mr-2">
              <img src={appleIcon} alt="Apple" className="h-5 w-5" />
            </span>
            <span className="font-poppins font-semibold text-base leading-6">
              Sign Up with Apple
            </span>
          </button> */}
          <p className="text-center text-gray-500 font-poppins font-medium text-base leading-6">
            Already have an account?{" "}
            <Link to="/partner/login" className="text-teal-500 hover:underline">
              Login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default PartnerFlow;
