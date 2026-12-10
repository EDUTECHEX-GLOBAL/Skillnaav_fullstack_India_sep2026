// SchoolAdminAccounts.js
import React, { useState, useEffect } from "react";
import jsPDF from "jspdf";
import axios from "../../../../api/axiosInstance";
import { AiOutlineLeft, AiOutlineRight, AiOutlineClose, AiOutlineLoading3Quarters } from "react-icons/ai";


const SchoolAdminAccounts = () => {
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const fetchAdmins = async () => {
      try {
        const response = await axios.get("/api/school-admin/schooladmins");
        const adminsWithStatus = response.data.map((admin) => ({
          ...admin,
          status: admin.isApproved ? "Approved" : "Pending",
          ...admin.profile // assuming profile fields (affiliation, contactPhone, etc.) are inside profile object
        }));
        setAdmins(adminsWithStatus);
        setLoading(false);
      } catch (err) {
        setError("Failed to fetch school admins.");
        setLoading(false);
      }
    };

    fetchAdmins();
  }, []);


  const filteredAdmins = admins.filter((admin) =>
    admin.schoolName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    admin.contactEmail.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleApprove = async () => {
    setActionLoading(true);
    try {
      await axios.patch(`/api/school-admin/approve/${confirmAction.adminId}`);

      setAdmins((prev) =>
        prev.map((admin) =>
          admin._id === confirmAction.adminId ? { ...admin, status: "Approved" } : admin
        )
      );
      setConfirmAction(null);
    } catch (err) {
      alert("Approval failed.");
    } finally {
      setActionLoading(false);
    }
  };


  const handleReject = async () => {
    setActionLoading(true);
    try {
      await axios.patch(`/api/school-admin/reject/${confirmAction.adminId}`);
      setAdmins((prev) =>
        prev.map((admin) =>
          admin._id === confirmAction.adminId ? { ...admin, status: "Rejected" } : admin
        )
      );
      setConfirmAction(null);
    } catch (err) {
      alert("Rejection failed.");
    } finally {
      setActionLoading(false);
    }
  };


  const confirmActionHandler = () => {
    if (confirmAction.type === "approve") handleApprove();
    else handleReject();
  };

  const openModal = (admin) => {
    setSelectedAdmin(admin);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setSelectedAdmin(null);
    setIsModalOpen(false);
  };

  const openConfirmationModal = (adminId, type) => {
    setConfirmAction({ adminId, type });
  };

  const downloadPDF = () => {
    if (!selectedAdmin) return;

    const val = (v) =>
      v !== undefined && v !== null && String(v).trim() !== ""
        ? String(v).trim()
        : "N/A";

    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;
    const contentWidth = pageWidth - margin * 2;

    // Top Header Banner
    doc.setFillColor(29, 78, 216); // blue-700
    doc.rect(0, 0, pageWidth, 38, "F");
    doc.setFillColor(13, 148, 136); // teal accent strip
    doc.rect(0, 38, pageWidth, 2.5, "F");

    doc.setTextColor(191, 219, 254);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("EDUTECHEX  |  ADMIN VERIFICATION RECORD", margin, 13);

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("School Admin Details", margin, 25);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(219, 234, 254);
    doc.text("Full profile submitted for institutional verification", margin, 32.5);

    // Status Pill in header (right side)
    const statusText = val(selectedAdmin.status || "Pending");
    const statusPalette =
      statusText === "Approved"
        ? { bg: [220, 252, 231], fg: [21, 128, 61] }
        : statusText === "Rejected"
          ? { bg: [254, 226, 226], fg: [185, 28, 28] }
          : { bg: [254, 249, 195], fg: [161, 98, 7] };

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    const pillW = Math.max(26, doc.getTextWidth(statusText) + 12);
    const pillX = pageWidth - margin - pillW;
    doc.setFillColor(...statusPalette.bg);
    doc.roundedRect(pillX, 14, pillW, 9, 4.5, 4.5, "F");
    doc.setTextColor(...statusPalette.fg);
    doc.text(statusText, pillX + pillW / 2, 19.8, { align: "center" });

    let y = 50;

    // School Summary Highlight Card
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.roundedRect(margin, y, contentWidth, 24, 3, 3, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("INSTITUTION", margin + 6, y + 7.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    const schoolTitleLines = doc.splitTextToSize(val(selectedAdmin.schoolName), contentWidth - 65);
    doc.text(schoolTitleLines[0], margin + 6, y + 15);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Affiliation: ${val(selectedAdmin.affiliation)}`, margin + 6, y + 20.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    const generatedLabel = `Generated: ${new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })}`;
    doc.text(generatedLabel, pageWidth - margin - 6, y + 14.5, { align: "right" });

    y += 33;

    // Helper to render a section header + 2-column grid of rounded field cards
    const renderSection = (sectionTitle, fields) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(30, 64, 175);
      doc.text(sectionTitle.toUpperCase(), margin, y);

      doc.setDrawColor(219, 234, 254);
      doc.setLineWidth(0.6);
      doc.line(margin, y + 2.5, pageWidth - margin, y + 2.5);
      y += 7;

      const colGap = 6;
      const colW = (contentWidth - colGap) / 2;

      for (let i = 0; i < fields.length; i += 2) {
        const pair = [fields[i], fields[i + 1]].filter(Boolean);
        const prepared = pair.map((item) => {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(10);
          const lines = doc.splitTextToSize(val(item.value), colW - 10);
          return { ...item, lines };
        });
        const maxLines = Math.max(...prepared.map((p) => p.lines.length), 1);
        const rowHeight = Math.max(17, 10.5 + maxLines * 5);

        if (y + rowHeight > pageHeight - 24) {
          doc.addPage();
          y = margin;
        }

        const rowY = y;
        prepared.forEach((item, colIdx) => {
          const x = margin + colIdx * (colW + colGap);
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.35);
          doc.roundedRect(x, rowY, colW, rowHeight, 2.5, 2.5, "FD");

          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.8);
          doc.setTextColor(100, 116, 139);
          doc.text(item.label.toUpperCase(), x + 5, rowY + 6);

          doc.setFont("helvetica", item.isLink ? "normal" : "bold");
          doc.setFontSize(10);
          if (item.isLink && val(item.value) !== "N/A") {
            doc.setTextColor(37, 99, 235);
          } else if (val(item.value) === "N/A") {
            doc.setTextColor(148, 163, 184);
          } else {
            doc.setTextColor(15, 23, 42);
          }
          doc.text(item.lines, x + 5, rowY + 12.2);
        });

        y += rowHeight + 4.5;
      }

      y += 4;
    };

    renderSection("Contact Information", [
      { label: "Contact Person", value: selectedAdmin.contactPerson },
      { label: "Email Address", value: selectedAdmin.contactEmail || selectedAdmin.email },
      { label: "Phone Number", value: selectedAdmin.contactPhone },
      { label: "Website", value: selectedAdmin.website, isLink: true },
    ]);

    renderSection("Address & Location", [
      { label: "Street Address", value: selectedAdmin.address },
      { label: "City", value: selectedAdmin.city },
      { label: "State / Province", value: selectedAdmin.province || selectedAdmin.state },
      { label: "Postal Code", value: selectedAdmin.postalCode },
      { label: "Country", value: selectedAdmin.country },
      { label: "Account Status", value: statusText },
    ]);

    // Footer
    const footerY = pageHeight - 13;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text("Edutechex — School Admin Account Verification Summary", margin, footerY);
    doc.text("Page 1 of 1", pageWidth - margin, footerY, { align: "right" });

    const safeName = val(selectedAdmin.schoolName).replace(/[^a-zA-Z0-9_-]+/g, "_");
    doc.save(`${safeName}_Details.pdf`);
  };

  const indexOfLast = currentPage * itemsPerPage;
  const indexOfFirst = indexOfLast - itemsPerPage;
  const currentAdmins = filteredAdmins.slice(indexOfFirst, indexOfLast);
  const totalPages = Math.ceil(filteredAdmins.length / itemsPerPage);

  const getPaginationItems = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, "ellipsis-right", totalPages];
    }

    if (currentPage >= totalPages - 3) {
      return [1, "ellipsis-left", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }

    return [1, "ellipsis-left", currentPage - 1, currentPage, currentPage + 1, "ellipsis-right", totalPages];
  };

  const nextPage = () => setCurrentPage((page) => Math.min(page + 1, totalPages));
  const prevPage = () => setCurrentPage((page) => Math.max(page - 1, 1));

  const handleSearch = (e) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  if (loading) return <div className="text-center py-20">Loading...</div>;
  if (error) return <div className="text-center text-red-500">Error: {error}</div>;

  return (
    <div className="p-6 bg-white rounded-lg shadow-lg max-w-6xl mx-auto font-poppins">
      <h2 className="text-3xl font-bold text-center text-blue-700 mb-6">School Admin Accounts for Approval</h2>

      <div className="relative mb-4">
        <input
          type="text"
          value={searchQuery}
          onChange={handleSearch}
          placeholder="Search by School Name or Email"
          className="input-reset w-full p-3 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setCurrentPage(1);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 rounded-full transition-colors"
            aria-label="Clear search"
          >
            <AiOutlineClose size={16} />
          </button>
        )}
      </div>

      <div className="overflow-x-auto shadow-md rounded-lg">
        <table className="w-full table-auto border-collapse whitespace-nowrap min-w-max">
          <thead className="bg-blue-100 text-left">
            <tr>
              <th className="px-4 py-3 font-semibold text-gray-700">S.No</th>
              <th className="px-4 py-3 font-semibold text-gray-700">School Name</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Email</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Status</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Actions</th>
            </tr>
          </thead>
          <tbody>
            {currentAdmins.map((admin, idx) => (
              <tr key={admin._id} className="text-sm border-t hover:bg-gray-50">
                <td className="px-4 py-3">{indexOfFirst + idx + 1}</td>
                <td className="px-4 py-3 font-medium">{admin.schoolName}</td>
                <td className="px-4 py-3">{admin.email}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${admin.status === 'Approved' ? 'bg-green-100 text-green-600' : admin.status === 'Rejected' ? 'bg-red-100 text-red-600' : 'bg-yellow-100 text-yellow-600'}`}>
                    {admin.status}
                  </span>
                </td>
                <td className="px-4 py-3 space-x-2">
                  <button className="text-blue-600 hover:underline" onClick={() => openModal(admin)}>Details</button>
                  <button className="text-green-600 hover:underline" disabled={admin.status === 'Approved'} onClick={() => openConfirmationModal(admin._id, 'approve')}>Approve</button>
                  <button className="text-red-600 hover:underline" disabled={admin.status === 'Rejected'} onClick={() => openConfirmationModal(admin._id, 'reject')}>Reject</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filteredAdmins.length > itemsPerPage && (
        <div className="mt-6 flex justify-center">
          <div className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white/95 p-1.5 shadow-[0_14px_30px_-18px_rgba(15,23,42,0.35)]">
            <button
              onClick={prevPage}
              disabled={currentPage === 1}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl border px-3 sm:px-4 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 ${
                currentPage === 1
                  ? "border-transparent bg-slate-50 text-slate-400 cursor-not-allowed"
                  : "border-transparent bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-700"
              }`}
              aria-label="Go to previous page"
            >
              <AiOutlineLeft size={16} />
              <span className="hidden sm:inline">Previous</span>
            </button>

            <div className="hidden sm:flex items-center gap-1">
              {getPaginationItems().map((item, index) => {
                if (typeof item !== "number") {
                  return (
                    <span
                      key={`${item}-${index}`}
                      className="flex h-10 min-w-[2.25rem] items-center justify-center rounded-xl bg-slate-50 px-2 text-sm font-medium text-slate-400"
                    >
                      ...
                    </span>
                  );
                }

                return (
                  <button
                    key={item}
                    onClick={() => setCurrentPage(item)}
                    className={`flex h-10 min-w-[2.5rem] items-center justify-center rounded-xl px-3 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 ${
                      currentPage === item
                        ? "bg-blue-600 text-white shadow-[0_10px_18px_-12px_rgba(37,99,235,0.85)]"
                        : "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                    aria-label={`Go to page ${item}`}
                    aria-current={currentPage === item ? "page" : undefined}
                  >
                    {item}
                  </button>
                );
              })}
            </div>

            <div className="flex h-10 min-w-[4.75rem] items-center justify-center rounded-xl bg-slate-50 px-4 text-sm font-semibold text-slate-700 sm:hidden">
              {currentPage} / {totalPages}
            </div>

            <button
              onClick={nextPage}
              disabled={currentPage === totalPages}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl border px-3 sm:px-4 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 ${
                currentPage === totalPages
                  ? "border-transparent bg-slate-50 text-slate-400 cursor-not-allowed"
                  : "border-transparent bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-700"
              }`}
              aria-label="Go to next page"
            >
              <span className="hidden sm:inline">Next</span>
              <AiOutlineRight size={16} />
            </button>
          </div>
        </div>
      )}

      {isModalOpen && selectedAdmin && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl px-8 py-6 max-h-[90vh] overflow-y-auto font-poppins">

            {/* Modal Header */}
            <div className="mb-6">
              <h2 className="text-3xl font-semibold text-center text-blue-700">
                School Admin Details
              </h2>
              <p className="text-sm text-center text-gray-500 mt-1">
                Full profile submitted for verification
              </p>
            </div>

            {/* Modal Body */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm text-gray-800">
              <div>
                <label className="font-semibold block">School Name</label>
                <p>{selectedAdmin.schoolName}</p>
              </div>
              <div>
                <label className="font-semibold block">Affiliation</label>
                <p>{selectedAdmin.affiliation}</p>
              </div>
              <div>
                <label className="font-semibold block">Address</label>
                <p>{selectedAdmin.address}</p>
              </div>
              <div>
                <label className="font-semibold block">City</label>
                <p>{selectedAdmin.city}</p>
              </div>
              <div>
                <label className="font-semibold block">State</label>
                <p>{selectedAdmin.province || selectedAdmin.state || "N/A"}</p>
              </div>
              <div>
                <label className="font-semibold block">Postal Code</label>
                <p>{selectedAdmin.postalCode}</p>
              </div>
              <div>
                <label className="font-semibold block">Country</label>
                <p>{selectedAdmin.country}</p>
              </div>
              <div>
                <label className="font-semibold block">Website</label>
                {selectedAdmin.website && selectedAdmin.website.trim() ? (
                  <a
                    href={
                      /^https?:\/\//i.test(selectedAdmin.website.trim())
                        ? selectedAdmin.website.trim()
                        : `https://${selectedAdmin.website.trim()}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 underline break-all"
                  >
                    {selectedAdmin.website}
                  </a>
                ) : (
                  <p className="text-gray-500">N/A</p>
                )}
              </div>
              <div>
                <label className="font-semibold block">Contact Person</label>
                <p>{selectedAdmin.contactPerson}</p>
              </div>
              <div>
                <label className="font-semibold block">Email</label>
                <p>{selectedAdmin.contactEmail}</p>
              </div>
              <div>
                <label className="font-semibold block">Phone</label>
                <p>{selectedAdmin.contactPhone}</p>
              </div>
              <div>
                <label className="font-semibold block">Status</label>
                <span className={`inline-block px-2 py-1 text-xs rounded-full font-semibold ${selectedAdmin.status === "Approved"
                    ? "bg-green-100 text-green-700"
                    : selectedAdmin.status === "Rejected"
                      ? "bg-red-100 text-red-700"
                      : "bg-yellow-100 text-yellow-700"
                  }`}>
                  {selectedAdmin.status}
                </span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end mt-8 gap-4">
              <button
                className="bg-blue-600 text-white px-5 py-2 rounded-md hover:bg-blue-700 transition duration-200"
                onClick={downloadPDF}
              >
                Download PDF
              </button>
              <button
                className="bg-gray-200 text-gray-800 px-5 py-2 rounded-md hover:bg-gray-300 transition duration-200"
                onClick={closeModal}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md text-center">
            <h3 className="text-lg font-bold mb-4">Confirm {confirmAction.type}?</h3>
            <div className="inline-flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={actionLoading}
                onClick={confirmActionHandler}
                className={`inline-flex items-center justify-center gap-2 text-white px-4 py-2 rounded font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                  confirmAction.type === "reject"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-green-500 hover:bg-green-600"
                }`}
              >
                {actionLoading && <AiOutlineLoading3Quarters className="animate-spin" size={14} />}
                {actionLoading ? "Processing..." : "Yes"}
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setConfirmAction(null)}
                className="bg-gray-300 hover:bg-gray-400 text-black px-4 py-2 rounded font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SchoolAdminAccounts;
