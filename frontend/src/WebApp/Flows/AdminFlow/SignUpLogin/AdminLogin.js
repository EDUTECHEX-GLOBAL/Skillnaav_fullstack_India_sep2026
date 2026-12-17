// File: AdminLogin.js

import React, { useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { useNavigate, Link } from "react-router-dom";
import axios from "../../../../api/axiosInstance";
import Loading from "../../../Warnings/Loading/Loading";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEye, faEyeSlash } from "@fortawesome/free-solid-svg-icons";
import adminImage from "../../../../assets-webapp/partner.jpg";

// Validation schema for Formik
const validationSchema = Yup.object({
  email: Yup.string().email("Invalid email address").required("Required"),
  password: Yup.string().required("Required"),
});

const AdminLogin = () => {
  const rememberedAdminEmail = localStorage.getItem("rememberedAdminEmail") || "";
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (values, { setSubmitting }) => {
    setError("");
    setLoading(true);

    try {
      if (values.rememberMe) {
        localStorage.setItem("rememberedAdminEmail", values.email);
      } else {
        localStorage.removeItem("rememberedAdminEmail");
      }
      // API configuration
      const config = {
        headers: {
          "Content-Type": "application/json",
        },
      };

      // ✅ Call login API first, then use data
      const response = await axios.post("/api/admin/login", values, config);
      const data = response.data;

      console.log("Login response:", data);

      // ✅ If OTP is required, go to OTP page (do not store token yet)
      if (data?.otpRequired) {
        const remFlag = values.rememberMe ? "1" : "0";
        navigate(
          `/admin/login-otp?email=${encodeURIComponent(values.email)}&rememberMe=${remFlag}`,
        );
        return;
      }

      // ✅ Fallback: if backend returns token directly
      const resolvedRole =
        data.role || (data.isAdmin ? "Super Admin" : "Support Admin");
      localStorage.setItem("adminToken", data.token);
      localStorage.setItem(
        "adminInfo",
        JSON.stringify({
          id: data.id,
          name: data.name,
          email: data.email,
          isAdmin: Boolean(data.isAdmin),
          role: resolvedRole,
          pic: data.pic,
        })
      );
      sessionStorage.removeItem("adminSelectedTab");

      navigate("/admin-main-page");
    } catch (err) {
      console.error("Login error:", err.response || err.message);
      setError(err.response?.data?.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col xl:flex-row font-poppins bg-white">
      <div className="hidden xl:flex xl:w-1/2 items-center justify-center bg-gray-50">
        <img src={adminImage} alt="Admin Login" className="w-full h-full object-cover" />
      </div>

      <div className="flex flex-col items-center justify-center px-4 py-8 sm:p-8 w-full xl:w-1/2 bg-white flex-1 min-h-screen">
        <div className="w-full max-w-md flex flex-col justify-center">
          <h1 className="text-3xl font-extrabold mb-4 text-center text-gray-800">Admin Login</h1>
          <h2 className="text-lg font-medium mb-6 text-center text-gray-600">Sign in to access the dashboard</h2>

          {error && (
            <div className="bg-red-200 text-red-600 p-3 mb-4 text-center rounded-lg">
              {error}
            </div>
          )}

          {loading ? (
            <Loading />
          ) : (
            <Formik
              initialValues={{
                email: rememberedAdminEmail,
                password: "",
                rememberMe: Boolean(rememberedAdminEmail),
              }}
              validationSchema={validationSchema}
              onSubmit={handleSubmit}
            >
              {({ isSubmitting }) => (
                <Form className="space-y-4">
                  {/* Email Field */}
                  <div>
                    <Field
                      type="email"
                      name="email"
                      placeholder="Enter your email"
                      className="w-full !mt-0 p-4 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-400"
                    />
                    <ErrorMessage name="email" component="div" className="text-red-500 text-sm mt-1" />
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="relative flex items-center">
                      <Field
                        type={showPassword ? "text" : "password"}
                        name="password"
                        placeholder="Enter your password"
                        className="w-full !mt-0 p-4 pr-16 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-400"
                      />

                      <button
                        type="button"
                        className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer focus:outline-none text-gray-600 hover:text-gray-800"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        <FontAwesomeIcon
                          icon={showPassword ? faEyeSlash : faEye}
                          size="lg"
                        />
                      </button>
                    </div>

                    <ErrorMessage name="password" component="div" className="text-red-500 text-sm mt-1" />
                  </div>

                  {/* Forgot Password Link */}
                  <div className="flex justify-end -mt-2">
                    <Link
                      to="/admin/forgot-password"
                      className="text-sm text-blue-600 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>

                  {/* Submit Button */}
                  {/* Remember Me */}
                  <div className="flex items-center mb-6">
                    <Field
                      type="checkbox"
                      name="rememberMe"
                      id="rememberMe"
                      className="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 transition duration-150 ease-in-out cursor-pointer"
                    />
                    <label
                      htmlFor="rememberMe"
                      className="ml-2 text-sm text-gray-700 cursor-pointer select-none leading-none"
                    >
                      Remember me
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-blue-500 text-white p-4 rounded-lg hover:bg-blue-600 transition-colors duration-300 shadow-md"
                  >
                    Sign In
                  </button>
                </Form>
              )}
            </Formik>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
//axios should be imported from the correct path and not from the school admin flow. Also, export default should be at the end of the file.
//changes
