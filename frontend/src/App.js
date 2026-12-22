import React, { Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import lazyWithRetry from "./utils/lazyWithRetry";
import ChunkErrorBoundary from "./components/ChunkErrorBoundary";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import PageLoader from "./components/PageLoader";
import FeedbackModal from "./components/FeedbackModal/FeedbackModal";
import FeedbackProvider from "./context/FeedbackContext";
import GlobalEdutechexFavicon from "./components/GlobalEdutechexFavicon";
import EdutechexTabBrandingLayout from "./components/EdutechexTabBrandingLayout";
import ScrollToTop from "./components/ScrollToTop";
import axios from "./api/axiosInstance";
import { isB2BHost } from "./utils/domain";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

// Dedicated visitor tracker for all public route views
const VisitorTracker = () => {
  const location = useLocation();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const path = location.pathname || "/";
    if (path.startsWith("/admin")) return;

    const track = async () => {
      try {
        const key = `edutechex_track_${path}`;
        const last = sessionStorage.getItem(key);
        const now = Date.now();
        if (!last || now - Number(last) > 20 * 1000) {
          sessionStorage.setItem(key, String(now));
          await axios.post("/api/contact/track-visitor", {
            page: path,
          });
        }
      } catch (err) {
        // silent
      }
    };
    track();
  }, [location.pathname]);

  return null;
};

// ---------- LAZY IMPORTS ----------
const Home = lazyWithRetry(() => import("./pages/Home/Home"));
const Admin = lazyWithRetry(() => import("./pages/Admin"));
const Login = lazyWithRetry(() => import("./pages/Admin/Login"));
const PricingPage = lazyWithRetry(() => import("./pages/PricingPage"));
const FeaturesPage = lazyWithRetry(() => import("./pages/FeaturesPage"));
const FaqPage = lazyWithRetry(() => import("./pages/FaqPage"));
const ContactPage = lazyWithRetry(() => import("./pages/ContactPage"));
const VisionPage = lazyWithRetry(() => import("./pages/VisionPage"));
const VisaPage = lazyWithRetry(() => import("./pages/VisaPage"));
const PrivacyPage = lazyWithRetry(() => import("./pages/PrivacyPage"));
const TermsPage = lazyWithRetry(() => import("./pages/TermsPage"));
const VerifyCertificate = lazyWithRetry(() => import("./WebApp/MainPage/VerifyCertificate"));
const UserCreateAccount = lazyWithRetry(() => import("./WebApp/Flows/UserFlow/SignUpLogin/UserCreateAccount"));
const UserLogin = lazyWithRetry(() => import("./WebApp/Flows/UserFlow/SignUpLogin/UserLogin"));
const UserFlow = lazyWithRetry(() => import("./WebApp/Flows/UserFlow/UserFlow"));
const UserMainPage = lazyWithRetry(() => import("./WebApp/Flows/UserFlow/MainPage/UserMainPage"));
const UserSupportPage = lazyWithRetry(() => import("./WebApp/Flows/UserFlow/MainPage/support/UserSupportPage"));
const UserforgotPassword = lazyWithRetry(() => import("./WebApp/Flows/UserFlow/SignUpLogin/UserforgotPassword"));
const EdutechexAnalysis = lazyWithRetry(() => import("./WebApp/Flows/UserFlow/MainPage/EdutechexAnalysis"));
const PartnerFlow = lazyWithRetry(() => import("./WebApp/Flows/PartnerFlow/PartnerFlow"));
const PartnerCreateAccount = lazyWithRetry(() => import("./WebApp/Flows/PartnerFlow/SignUpLogin/PartnerCreateAccount"));
const PartnerLogin = lazyWithRetry(() => import("./WebApp/Flows/PartnerFlow/SignUpLogin/PartnerLogin"));
const PartnerProfilePicture = lazyWithRetry(() => import("./WebApp/Flows/PartnerFlow/SignUpLogin/UserProfileBuilding/PartnerProfilePicture"));
const PartnerMainPage = lazyWithRetry(() => import("./WebApp/Flows/PartnerFlow/MainPage/PartnerMainPage"));
const PartnerSupportPage = lazyWithRetry(() => import("./WebApp/Flows/PartnerFlow/MainPage/PartnerSupportPage"));
const PartnerforgotPassword = lazyWithRetry(() => import("./WebApp/Flows/PartnerFlow/SignUpLogin/PartnerforgotPassword"));
const AdminCreateAccount = lazyWithRetry(() => import("./WebApp/Flows/AdminFlow/SignUpLogin/AdminCreateAccount"));
const AdminLogin = lazyWithRetry(() => import("./WebApp/Flows/AdminFlow/SignUpLogin/AdminLogin"));
const AdminLoginOtp = lazyWithRetry(() => import("./WebApp/Flows/AdminFlow/SignUpLogin/AdminLoginOtp"));
const AdminForgotPassword = lazyWithRetry(() => import("./WebApp/Flows/AdminFlow/SignUpLogin/AdminForgotPassword"));
const AdminResetPassword = lazyWithRetry(() => import("./WebApp/Flows/AdminFlow/SignUpLogin/AdminResetPassword"));
const AdminProfileForm = lazyWithRetry(() => import("./WebApp/Flows/AdminFlow/SignUpLogin/AdminProfileBuilding/AdminProfileForm"));
const AdminProfilePicture = lazyWithRetry(() => import("./WebApp/Flows/AdminFlow/SignUpLogin/AdminProfileBuilding/AdminProfilePicture"));
const AdminMainPage = lazyWithRetry(() => import("./WebApp/Flows/AdminFlow/MainPage/AdminMainPage"));
const TryforFree = lazyWithRetry(() => import("./WebApp/TryforFree"));
const SchoolAdminFlow = lazyWithRetry(() => import("./WebApp/Flows/SchoolAdminFlow/SchoolAdminFlow"));
const SchoolAdminResetPassword = lazyWithRetry(() => import("./WebApp/Flows/SchoolAdminFlow/SignUpLogin/SchoolAdminResetPassword"));
const SchoolAdminForgotPassword = lazyWithRetry(() => import("./WebApp/Flows/SchoolAdminFlow/SignUpLogin/SchoolAdminForgotPassword"));
const SchoolAdminSupportPage = lazyWithRetry(() => import("./WebApp/Flows/SchoolAdminFlow/MainPage/pages/SchoolAdminSupportPage"));

function App() {
  const isB2B = isB2BHost();

  return (
    <FeedbackProvider>
     <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <VisitorTracker />
        <ScrollToTop />
        <GlobalEdutechexFavicon />
        <ToastContainer position="top-right" autoClose={3000} />
        <ChunkErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
            {isB2B ? (
              /* 🏫 Dedicated B2B / Campus Subdomain Routes */
              <>
                <Route path="/" element={<UserLogin />} />
                <Route path="/login" element={<UserLogin />} />
                <Route path="/b2b" element={<UserLogin />} />
                <Route path="/b2b/login" element={<UserLogin />} />
                <Route path="/b2b-student/login" element={<UserLogin />} />
                <Route path="/user/login" element={<UserLogin />} />
                <Route path="/user" element={<UserLogin />} />
                <Route path="/user-create-account" element={<UserCreateAccount />} />

                {/* Both separate B2B URL and standard URL routes */}
                <Route path="/b2b-main-page/*" element={<UserMainPage />} />
                <Route path="/user-main-page/*" element={<UserMainPage />} />
                <Route path="/user-support" element={<UserSupportPage />} />
                <Route path="/user-forgot-password" element={<UserforgotPassword />} />
                <Route path="/edutechex-analysis" element={<EdutechexAnalysis />} />
                <Route path="/verify/:certificateId" element={<VerifyCertificate />} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </>
            ) : (
              /* 🌐 Main Domain Routes (e.g., localhost:3000 or edutechex.com) */
              <>
                {/* Website */}
                <Route path="/" element={<Home />} />
                <Route path="/features" element={<FeaturesPage />} />
                <Route path="/team" element={<Navigate to="/" replace />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/faqs" element={<FaqPage />} />
                <Route path="/immigration-faq" element={<FaqPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/vision" element={<VisionPage />} />
                <Route path="/about" element={<VisionPage />} />
                <Route path="/about-edutechex" element={<VisionPage />} />
                <Route path="/about-skillnaav" element={<VisionPage />} />
                <Route path="/visa" element={<VisaPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/verify/:certificateId" element={<VerifyCertificate />} />

                {/* User */}
                <Route path="/user" element={<UserFlow />} />
                <Route path="/user-create-account" element={<UserCreateAccount />} />
                <Route path="/user/login" element={<UserLogin />} />
                <Route path="/b2b/login" element={<UserLogin />} />
                <Route path="/b2b-student/login" element={<UserLogin />} />
                <Route path="/b2b" element={<UserLogin />} />

                {/* Separate URL for B2B Student + standard route */}
                <Route path="/b2b-main-page/*" element={<UserMainPage />} />
                <Route path="/user-main-page/*" element={<UserMainPage />} />
                <Route path="/user-support" element={<UserSupportPage />} />
                <Route path="/user-forgot-password" element={<UserforgotPassword />} />

                <Route path="/edutechex-analysis" element={<EdutechexAnalysis />} />

                {/* Partner */}
                <Route path="/partner" element={<PartnerFlow />} />
                <Route path="/partner-create-account" element={<PartnerCreateAccount />} />
                <Route path="/partner/login" element={<PartnerLogin />} />
                <Route path="/partner-profile-picture" element={<PartnerProfilePicture />} />
                <Route path="/partner-main-page/*" element={<PartnerMainPage />} />
                <Route path="/partner-support" element={<PartnerSupportPage />} />
                <Route path="/partner-forgot-password" element={<PartnerforgotPassword />} />

                <Route element={<EdutechexTabBrandingLayout />}>
                  {/* Admin */}
                  <Route path="/admin" element={<Admin />} />
                  <Route path="/admin-login" element={<Login />} />
                  <Route path="/admin-create-account" element={<AdminCreateAccount />} />
                  <Route path="/admin/login" element={<AdminLogin />} />
                  <Route path="/admin/login-otp" element={<AdminLoginOtp />} />
                  <Route path="/admin/forgot-password" element={<AdminForgotPassword />} />
                  <Route path="/admin/reset-password" element={<AdminResetPassword />} />
                  <Route path="/admin-profile-form" element={<AdminProfileForm />} />
                  <Route path="/admin-profile-picture" element={<AdminProfilePicture />} />
                  <Route path="/admin-main-page/*" element={<AdminMainPage />} />

                  {/* School */}
                  <Route path="/schooladmin/*" element={<SchoolAdminFlow />} />
                  <Route path="/schooladmin-support" element={<SchoolAdminSupportPage />} />
                  <Route path="/schooladmin/reset-password/:token" element={<SchoolAdminResetPassword />} />
                  <Route path="/schooladmin/forgot-password" element={<SchoolAdminForgotPassword />} />
                </Route>

                <Route path="/choose-role" element={<TryforFree />} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </>
            )}
            </Routes>
          </Suspense>
        </ChunkErrorBoundary>

        <FeedbackModal />
      </BrowserRouter>
    </FeedbackProvider>
  );
}

export default App;
