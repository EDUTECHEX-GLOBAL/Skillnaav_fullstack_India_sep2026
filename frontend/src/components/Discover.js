import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Carousel } from "antd";
import HeroImage from "../assets/app_mockup_edutechex.png";
import BlueArrow from "../assets/blue-button.svg";
import Google from "../assets/Google.svg";
import Slack from "../assets/Slack.svg";
import Trustpilot from "../assets/Trustpilot.svg";
import Cnn from "../assets/CNN.svg";
import Clutch from "../assets/Clutch.svg";
import { useSelector } from "react-redux";
import { staticDiscoverData } from "../data/websiteContentData";

const Gradient = "/Gradient.webp";

const Discover = () => {
  const navigate = useNavigate();
  const { edutechexData } = useSelector((state) => state.root);

  const handleButtonClick = () => {
    navigate("/choose-role");
  };

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = "/Gradient.webp";
    link.type = "image/webp";
    link.setAttribute("fetchpriority", "high");
    document.head.appendChild(link);
    return () => {
      if (document.head.contains(link)) document.head.removeChild(link);
    };
  }, []);

  // Use live data if present, otherwise direct in-code static data
  const discover = edutechexData?.discover?.[0] || staticDiscoverData;
  const {
    discoverheading,
    discoversubheading,
    tryforfreebtn,
    viewpricebtn,
  } = discover;

  const renderCompanyImages = () => {
    const companies = [
      { src: Google, alt: "Google" },
      { src: Slack, alt: "Slack" },
      { src: Trustpilot, alt: "Trustpilot" },
      { src: Cnn, alt: "CNN" },
      { src: Clutch, alt: "Clutch" },
    ];

    return (
      <Carousel autoplay dots={false}>
        {companies.map((company, index) => (
          <div key={index}>
            <img
              src={company.src}
              alt={company.alt}
              className="w-24 h-24 object-contain mx-auto"
            />
          </div>
        ))}
      </Carousel>
    );
  };

  return (
    <div id="discover" className="pt-20 lg:pt-24">
      <div className="px-6 sm:px-10 lg:px-20 xl:px-32 text-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <h1 className="text-3xl sm:text-4xl font-medium text-gray-900 lg:text-5xl xl:text-6xl lg:leading-snug">
            {discoverheading}
          </h1>
          <p className="pt-4 sm:pt-6 text-base sm:text-lg text-gray-700 lg:text-lg xl:text-xl lg:leading-7">
            {discoversubheading}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6 pt-6 sm:pt-8">
            <button
              className="bg-blue-600 text-white w-full sm:w-auto px-4 sm:px-8 py-2 sm:py-4 rounded-md hover:bg-blue-700 transition duration-200 cursor-pointer"
              onClick={handleButtonClick}
            >
              {tryforfreebtn}
            </button>
            <button className="text-blue-600 font-medium flex items-center justify-center gap-2 w-full sm:w-auto px-4 sm:px-8 py-2 sm:py-4 rounded-md border border-blue-600 hover:bg-blue-100 transition duration-200 cursor-pointer">
              <a href="#pricing">{viewpricebtn}</a>
              <span>
                <img src={BlueArrow} alt="Learn More" />
              </span>
            </button>
          </div>
        </motion.div>
      </div>

      {/* Gradient & Mockup image */}
      <div className="relative flex flex-col items-center w-full mt-6 sm:mt-8">
        <div className="w-full relative overflow-hidden py-8 sm:py-12 lg:py-16 px-4 sm:px-8 lg:px-16">
          <img
            src={Gradient}
            alt=""
            fetchpriority="high"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />

          <div className="relative z-10 flex flex-col items-center gap-6 sm:gap-8 lg:gap-10 w-full">
            <div className="w-full flex items-center justify-center">
              <img
                src={HeroImage}
                alt="Hero"
                className="w-full max-w-[340px] sm:max-w-[540px] lg:max-w-[720px] xl:max-w-[840px] max-h-[210px] sm:max-h-[320px] lg:max-h-[420px] xl:max-h-[500px] object-contain"
              />
            </div>

            {/* Companies */}
            <div className="w-full lg:px-16 xl:px-24 text-center text-white">
              <p className="text-sm sm:text-lg lg:text-lg xl:text-xl font-medium mb-2 sm:mb-3">
                Navigate to the Best Companies
              </p>
              {renderCompanyImages()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Discover;