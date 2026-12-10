import React, { useEffect, useState } from "react";
import axios from "../../../../../api/axiosInstance";
import JobCard from "../Card";
import ApplyCards from "../ApplyCards";

/**
 * Shared view for all Top Sector internship pages with skeleton loading and error UI.
 */
const SectorInternshipsPage = ({ sector, title, description }) => {
  const [internships, setInternships] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const fetchSectorInternships = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await axios.get("/api/interns/approved", {
          params: { isPremium: false, sector },
        });
        if (active) {
          setInternships(res.data?.data || []);
        }
      } catch (err) {
        console.error("Error fetching sector internships:", err);
        if (active) {
          setError("Failed to load internships. Please try again.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchSectorInternships();
    return () => {
      active = false;
    };
  }, [sector]);

  if (loading) {
    return (
      <div className="py-2 px-0 sm:p-4 font-poppins w-full min-w-0">
        <div className="mb-4">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-1.5">
            {title}
          </h1>
          <p className="text-sm sm:text-base text-gray-500">{description}</p>
        </div>

        {/* Modern animated status pill */}
        <div className="flex items-center gap-3 mb-6 px-4 py-3 bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-100 rounded-xl shadow-xs">
          <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin shrink-0" />
          <p className="text-xs sm:text-sm text-indigo-700 font-medium">
            Loading {title.toLowerCase()}…
          </p>
        </div>

        {/* Responsive skeleton card grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 animate-pulse">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="bg-white border border-gray-200/80 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-11 h-11 bg-gray-200 rounded-xl shrink-0" />
                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="h-4 bg-gray-200 rounded-md w-3/4" />
                    <div className="h-3 bg-gray-100 rounded-md w-1/2" />
                  </div>
                </div>
                <div className="h-6 w-16 bg-purple-100/70 rounded-full shrink-0" />
              </div>

              <div className="space-y-2 pt-1">
                <div className="h-3 bg-gray-100 rounded w-5/6" />
                <div className="h-3 bg-gray-100 rounded w-2/3" />
                <div className="h-3 bg-gray-100 rounded w-1/2" />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <div className="h-6 w-20 bg-gray-100 rounded-full" />
                <div className="h-6 w-24 bg-gray-100 rounded-full" />
              </div>

              <div className="pt-2 border-t border-gray-100 flex justify-between items-center">
                <div className="h-9 bg-indigo-100/70 rounded-xl w-28" />
                <div className="h-4 bg-gray-100 rounded w-20" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-4 px-0 sm:p-4 font-poppins w-full min-w-0">
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-6 text-center shadow-xs">
          <p className="font-semibold text-sm sm:text-base">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="py-2 px-0 sm:p-4 font-poppins w-full min-w-0">
      <h1 className="text-2xl font-bold mb-2">
        {title} ({internships.length})
      </h1>

      <p className="text-gray-600 mb-4">{description}</p>

      {!selectedJob ? (
        <JobCard
          jobs={internships}
          searchTerm=""
          onViewDetails={(job) => setSelectedJob(job)}
        />
      ) : (
        <ApplyCards job={selectedJob} onBack={() => setSelectedJob(null)} />
      )}
    </div>
  );
};

export default SectorInternshipsPage;
