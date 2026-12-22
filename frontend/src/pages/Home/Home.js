// src/pages/Home/Home.js
import React, { Suspense, useEffect, useState } from "react";
import Navbar from "../../components/Navbar";
import { useSelector, useDispatch } from "react-redux";
import { Skeleton } from "antd";
import { Helmet } from "react-helmet";
import axios from "../../api/axiosInstance";
import { SetEdutechexData, HideLoading } from "../../redux/rootSlice";
import lazyWithRetry from "../../utils/lazyWithRetry";

const Discover = lazyWithRetry(() => import("../../components/Discover"));
const Vision = lazyWithRetry(() => import("../../components/Vision"));
const Features = lazyWithRetry(() => import("../../components/Features"));
const Pricing = lazyWithRetry(() => import("../../components/Pricing"));
const Faq = lazyWithRetry(() => import("../../components/Faq"));
const Contact = lazyWithRetry(() => import("../../components/Contact"));
const Footer = lazyWithRetry(() => import("../../components/Footer"));

function Home() {
  const { edutechexData } = useSelector((state) => state.root);
  const dispatch = useDispatch();
  const [pageLoading, setPageLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // ✅ FIXED: removed console.log statements not suitable for production
        const response = await axios.get("/api/edutechex/get-edutechex-data");
        dispatch(SetEdutechexData(response.data));
      } catch (error) {
        console.error("Error fetching Edutechex data:", error);
      } finally {
        setPageLoading(false);
        dispatch(HideLoading());
      }
    };

    if (!edutechexData || Object.keys(edutechexData).length === 0) {
      fetchData();
    } else {
      setPageLoading(false);
      dispatch(HideLoading());
    }
  }, [edutechexData, dispatch]);

  return (
    <div className="font-poppins">

      {/* ✅ ADDED: Helmet for homepage SEO — was completely missing before */}
      <Helmet>
  <title>EDUTECHEX - Navigate Your Skills</title>
  <meta
    name="description"
    content="EDUTECHEX helps you discover internships, assign instructors, and manage your learning journey through an AI-powered platform."
  />
  <link rel="canonical" href="https://www.edutechex.com/" />

  {/* Open Graph */}
  <meta property="og:title" content="EDUTECHEX - Navigate Your Skills" />
  <meta
    property="og:description"
    content="Discover internships, assign instructors, and manage schedules — all in one place."
  />
  <meta property="og:url" content="https://www.edutechex.com/" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="https://www.edutechex.com/edutechex-og.png" />

  {/* Twitter */}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="EDUTECHEX - Navigate Your Skills" />
  <meta
    name="twitter:description"
    content="Discover internships, assign instructors, and manage schedules — all in one place."
  />
  <meta name="twitter:image" content="https://www.edutechex.com/edutechex-og.png" />
</Helmet>

      <Navbar />

      <div className="pt-20">
        {pageLoading ? (
          <div className="px-[20px] lg:px-20 mx-auto">
            <Skeleton active />
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="px-[20px] lg:px-20 mx-auto">
                <Skeleton active />
              </div>
            }
          >
            <Discover />

            <div className="px-[20px] lg:px-20 mx-auto">
              <Vision className="mt-12 lg:mt-16" />
              <Features className="mt-6 lg:mt-8" />
              <Pricing className="mt-4 lg:mt-6" />
              <Faq className="mt-4 lg:mt-6" />
              <Contact className="mt-10 lg:mt-12" />
              <Footer className="mt-10 lg:mt-12" />
            </div>
          </Suspense>
        )}
      </div>
    </div>
  );
}

export default Home;
