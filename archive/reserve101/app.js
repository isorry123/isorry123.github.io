// =========================================================
// UNIT CONFIGURATION (Edit here when LPO / POC changes)
// =========================================================
const UNIT_CONFIG = {
  pocFullTitle: "STS1 Williams (Unit LPO)",
  pocShortName: "STS1 Williams",
  nrcName: "Groton Sub Base NRC"
};

// =========================================================
// ACRONYM DATABASE (Add or edit terms anytime)
// =========================================================
const ACRONYMS = [
  {
    term: "TUSWC",
    full: "Theater Undersea Warfare Command",
    category: "Mission",
    desc: "Our supported command in Norfolk, VA responsible for theater ASW asset coordination and subsurface tracking."
  },
  {
    term: "NRC",
    full: "Navy Reserve Center (formerly NOSC)",
    category: "Readiness",
    desc: "Groton Sub Base NRC—handles your administrative readiness, pay, medical/dental tracking, and mobilization processing."
  },
  {
    term: "SELRES",
    full: "Selected Reserve",
    category: "Readiness",
    desc: "Drilling Reservists attached to a unit who perform 48 drill periods and 12–14 days of AT per fiscal year."
  },
  {
    term: "IDT",
    full: "Inactive Duty Training",
    category: "Orders",
    desc: "Standard drill weekends (typically 4 drill periods per weekend; 1 period = 4 hours)."
  },
  {
    term: "IDTT",
    full: "Inactive Duty Training Travel",
    category: "Orders",
    desc: "Funded travel status allowing you to perform drill periods outside local commuting distance (e.g., traveling to Norfolk)."
  },
  {
    term: "AT",
    full: "Annual Training",
    category: "Orders",
    desc: "Mandatory 12–14 days of active duty per FY supporting TUSWC or an approved alternate watchfloor."
  },
  {
    term: "ADT",
    full: "Active Duty for Training",
    category: "Orders",
    desc: "Active duty orders used for formal Navy schools, rate training, or command-sponsored courses."
  },
  {
    term: "ADOS",
    full: "Active Duty for Operational Support (formerly ADSW)",
    category: "Orders",
    desc: "Voluntary longer-term active duty orders (30 days to 1+ year) advertised on ZipServe."
  },
  {
    term: "NROWS",
    full: "Navy Reserve Order Writing System",
    category: "Systems",
    desc: "The system used to apply for, route, and generate AT, ADT, and IDTT orders."
  },
  {
    term: "NRH",
    full: "Navy Reserve Homeport",
    category: "Systems",
    desc: "Primary CAC-enabled web portal housing unit SharePoint sites, NROWS, EDM, and Reserve announcements."
  },
  {
    term: "ZipServe",
    full: "Navy Reserve Opportunity Portal",
    category: "Systems",
    desc: "Job board for finding and applying to ADOS, mobilization, and short-term operational support billets."
  },
  {
    term: "EDM",
    full: "Enterprise Drill Management",
    category: "Systems",
    desc: "System used to view your unit drill schedule, request drill reschedules (reskeds), and track muster."
  },
  {
    term: "DTS",
    full: "Defense Travel System",
    category: "Systems",
    desc: "Used to book flights, rental cars, and lodging (authorizations) and claim reimbursement (vouchers) for AT/ADT/IDTT."
  },
  {
    term: "PHA",
    full: "Periodic Health Assessment",
    category: "Readiness",
    desc: "Annual medical screening. Must remain green through the end date of any orders or NROWS will block approval."
  },
  {
    term: "IMR",
    full: "Individual Medical Readiness",
    category: "Readiness",
    desc: "Your overall medical/dental/immunization status tracked in MRRS and NRRM."
  },
  {
    term: "TRUIC / UMUIC",
    full: "Training UIC / Unit Mobilization UIC",
    category: "Mission",
    desc: "TRUIC is where you drill locally (Groton); UMUIC is the operational unit you mobilize/support (TUSWC)."
  }
];

// =========================================================
// INITIALIZE PAGE & SLIDE DECK
// =========================================================
document.addEventListener("DOMContentLoaded", () => {
  // Inject POC names from config
  const pocHeaderEl = document.getElementById("poc-name");
  if (pocHeaderEl) pocHeaderEl.textContent = UNIT_CONFIG.pocFullTitle;

  document.querySelectorAll(".js-poc-short").forEach(el => {
    el.textContent = UNIT_CONFIG.pocShortName;
  });

  // Slide Deck Logic
  const slides = Array.from(document.querySelectorAll(".slide"));
  const tabs = Array.from(document.querySelectorAll(".tab-btn"));
  const prevBtn = document.getElementById("prev-slide");
  const nextBtn = document.getElementById("next-slide");
  const indicator = document.getElementById("slide-indicator");
  let currentSlide = 0;

  function showSlide(index) {
    if (index < 0 || index >= slides.length) return;
    currentSlide = index;

    slides.forEach((slide, i) => {
      slide.classList.toggle("active", i === currentSlide);
    });

    tabs.forEach((tab, i) => {
      const isActive = i === currentSlide;
      tab.classList.toggle("active", isActive);
      tab.setAttribute("aria-selected", isActive ? "true" : "false");
    });

    prevBtn.disabled = currentSlide === 0;
    nextBtn.disabled = currentSlide === slides.length - 1;
    indicator.textContent = `${currentSlide + 1} / ${slides.length}`;
  }

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const idx = parseInt(tab.getAttribute("data-slide"), 10);
      showSlide(idx);
    });
  });

  prevBtn.addEventListener("click", () => showSlide(currentSlide - 1));
  nextBtn.addEventListener("click", () => showSlide(currentSlide + 1));

  // =========================================================
  // ACRONYM TABLE RENDER & FILTERING
  // =========================================================
  const tbody = document.getElementById("acronym-tbody");
  const searchInput = document.getElementById("acronym-search");
  const categorySelect = document.getElementById("acronym-category");

  function renderAcronyms() {
    const query = searchInput.value.trim().toLowerCase();
    const category = categorySelect.value;

    const filtered = ACRONYMS.filter(item => {
      const matchesCategory = category === "all" || item.category === category;
      const matchesQuery =
        !query ||
        item.term.toLowerCase().includes(query) ||
        item.full.toLowerCase().includes(query) ||
        item.desc.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:#526071;">No matching acronyms found.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        item => `
        <tr>
          <td><strong>${item.term}</strong></td>
          <td>${item.full}</td>
          <td><span class="cat-tag">${item.category}</span></td>
          <td>${item.desc}</td>
        </tr>
      `
      )
      .join("");
  }

  searchInput.addEventListener("input", renderAcronyms);
  categorySelect.addEventListener("change", renderAcronyms);

  // Initial render
  renderAcronyms();
});
