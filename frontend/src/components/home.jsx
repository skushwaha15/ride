import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import bg from "../assets/car1.jpg";
import { 
  FaMapMarkerAlt, 
  FaSearch, 
  FaCar, 
  FaClock, 
  FaShieldAlt, 
  FaStar, 
  FaPhone, 
  FaEnvelope, 
  FaFacebook, 
  FaTwitter, 
  FaInstagram, 
  FaArrowRight,
  FaUser,
  FaSignOutAlt
} from "react-icons/fa";
import axios from 'axios';

// API URL - environment based
const API_URL = window.location.hostname === 'localhost' 
  ? 'http://localhost:10000' 
  : 'https://ride-backend-w2o0.onrender.com';

function Home() {
  const navigate = useNavigate();
  const [pickup, setPickup] = useState("");
  const [drop, setDrop] = useState("");
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [estimatedFare, setEstimatedFare] = useState(null);
  const [showEstimate, setShowEstimate] = useState(false);
  const [usingCurrentLocation, setUsingCurrentLocation] = useState(false);
  const [editingEmergencyContacts, setEditingEmergencyContacts] = useState(false);
  const [emergencyEmails, setEmergencyEmails] = useState('');
  const [emergencyPhones, setEmergencyPhones] = useState('');
  const [contactsNotice, setContactsNotice] = useState('');
  const [contactsSaving, setContactsSaving] = useState(false);

  // ============== LOAD USER ON STARTUP ==============
  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      try {
        const userData = JSON.parse(savedUser);
        setUser(userData);
        setEmergencyEmails((userData.emergencyContacts?.emails || []).join(', '));
        setEmergencyPhones((userData.emergencyContacts?.phones || []).join(', '));
        if (userData._id) {
          axios.get(`${API_URL}/api/users/${userData._id}/emergency-contacts`).then((response) => {
            const contacts = response.data.emergencyContacts || {};
            setEmergencyEmails((contacts.emails || []).join(', '));
            setEmergencyPhones((contacts.phones || []).join(', '));
          }).catch(() => {});
        }
      } catch (error) {
        console.error("Error loading user:", error);
        localStorage.removeItem('user');
      }
    }
  }, []);

  const saveEmergencyContacts = async () => {
    if (!user?._id) {
      setContactsNotice('Sign in to save emergency contacts.');
      return;
    }
    const emails = emergencyEmails.split(/[,;\n]+/).map((value) => value.trim()).filter(Boolean);
    const phones = emergencyPhones.split(/[,;\n]+/).map((value) => {
      const phone = value.trim();
      const digits = phone.replace(/\D/g, '');
      return phone.startsWith('+') ? `+${digits}` : digits;
    }).filter(Boolean);
    if (emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      setContactsNotice('Check the emergency email address format.');
      return;
    }
    if (phones.some((phone) => !/^\+?\d{7,15}$/.test(phone))) {
      setContactsNotice('Enter each phone number with 7 to 15 digits.');
      return;
    }
    setContactsSaving(true);
    setContactsNotice('Saving contacts…');
    try {
      const response = await axios.put(`${API_URL}/api/users/${user._id}/emergency-contacts`, {
        emails,
        phones
      });
      const updatedUser = { ...user, emergencyContacts: response.data.emergencyContacts };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setEmergencyEmails(updatedUser.emergencyContacts.emails.join(', '));
      setEmergencyPhones(updatedUser.emergencyContacts.phones.join(', '));
      setContactsNotice('Emergency contacts saved.');
    } catch (error) {
      setContactsNotice(error.response?.data?.error || 'Could not save emergency contacts.');
    } finally {
      setContactsSaving(false);
    }
  };

  // ============== GET CURRENT LOCATION ==============
  const getCurrentLocation = () => {
    setLoading(true);
    
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          
          try {
            const response = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
            );
            const data = await response.json();
            
            const address = data.display_name?.split(',')[0] || "Current Location";
            setPickup(address);
            setUsingCurrentLocation(true);
            
            sessionStorage.setItem("currentLocation", JSON.stringify({
              lat: latitude,
              lng: longitude,
              address: address
            }));
            
          } catch (error) {
            console.error("Error getting address:", error);
            setPickup("Current Location");
            setUsingCurrentLocation(true);
            
            sessionStorage.setItem("currentLocation", JSON.stringify({
              lat: latitude,
              lng: longitude,
              address: "Current Location"
            }));
          }
          
          setLoading(false);
        },
        (error) => {
          console.error("Error getting location:", error);
          alert("Please enable location access or enter pickup manually");
          setLoading(false);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0
        }
      );
    } else {
      alert("Geolocation is not supported by your browser");
      setLoading(false);
    }
  };

  // ============== CALCULATE DISTANCE ==============
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return (R * c).toFixed(1);
  };

  // ============== GET FARE ESTIMATE ==============
  const getEstimatedFare = async (pickupCoords, dropCoords) => {
    try {
      const res = await axios.get(`${API_URL}/api/fare/estimate`, {
        params: {
          pickupLat: pickupCoords.lat,
          pickupLng: pickupCoords.lng,
          dropLat: dropCoords.lat,
          dropLng: dropCoords.lng,
          vehicleType: 'Mini'
        }
      });
      if (res.data.success) {
        setEstimatedFare(res.data.fare);
        setShowEstimate(true);
        setTimeout(() => setShowEstimate(false), 5000);
      }
    } catch (error) {
      // Fallback calculation
      const distance = calculateDistance(
        pickupCoords.lat, pickupCoords.lng,
        dropCoords.lat, dropCoords.lng
      );
      const baseFare = 50;
      const perKm = 12;
      const fare = baseFare + (distance * perKm);
      setEstimatedFare(Math.round(fare));
      setShowEstimate(true);
      setTimeout(() => setShowEstimate(false), 5000);
    }
  };

  // ============== HANDLE SEARCH ==============
  const handleSearch = async () => {
    if (!drop) {
      alert("Please enter destination");
      return;
    }

    setLoading(true);
    
    try {
      // Get pickup coordinates
      let pickupCoords;
      const currentLocationData = JSON.parse(sessionStorage.getItem("currentLocation") || "{}");
      
      if (
        usingCurrentLocation ||
        pickup === "Current Location" ||
        (currentLocationData.address && pickup === currentLocationData.address)
      ) {
        if (currentLocationData.lat && currentLocationData.lng) {
          pickupCoords = {
            lat: currentLocationData.lat,
            lng: currentLocationData.lng,
            address: currentLocationData.address || "Current Location"
          };
        } else {
          throw new Error("Current location not available. Please tap Use Current again.");
        }
      } else if (pickup) {
        const pickupRes = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(pickup)}`
        );
        const pickupData = await pickupRes.json();
        
        if (pickupData.length > 0) {
          pickupCoords = {
            lat: parseFloat(pickupData[0].lat),
            lng: parseFloat(pickupData[0].lon),
            address: pickup
          };
        } else {
          throw new Error("Pickup location not found");
        }
      } else {
        throw new Error("Please enter pickup location or tap Use Current.");
      }
      
      // Get drop coordinates
      const dropRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(drop)}`
      );
      const dropData = await dropRes.json();
      
      if (dropData.length > 0) {
        const dropCoords = {
          lat: parseFloat(dropData[0].lat),
          lng: parseFloat(dropData[0].lon),
          address: drop
        };
        
        getEstimatedFare(pickupCoords, dropCoords);
        
        // Save search if user is logged in
        if (user) {
          try {
            await axios.post(`${API_URL}/api/users/${user._id}/recent-search`, {
              address: drop,
              type: 'search'
            });
          } catch (error) {
            console.log("Search not saved");
          }
        }
        
        // Navigate to map page
        navigate("/map", {
          state: {
            pickupLocation: pickupCoords,
            dropLocation: dropCoords,
            pickupAddress: pickupCoords.address || pickup,
            dropAddress: drop,
            userId: user?._id,
            estimatedFare: estimatedFare
          }
        });
      } else {
        alert("Destination location not found");
      }
    } catch (error) {
      console.error("Error:", error);
      alert(error.message || "Error finding locations. Please try again.");
    }
    
    setLoading(false);
  };

  // ============== HANDLE LOGOUT ==============
  const handleLogout = () => {
    localStorage.removeItem('user');
    setUser(null);
    setShowProfileMenu(false);
  };

  return (
    <div style={styles.container}>
      {/* NAVBAR */}
      <nav style={styles.navbar}>
        <div style={styles.navLeft}>
          <h2 style={styles.logo} onClick={() => navigate('/')}>
            <FaCar style={styles.logoIcon} />
            RIDE
          </h2>
        </div>
        
        <div style={styles.navRight}>
          {user ? (
            <div style={styles.userProfile} onClick={() => setShowProfileMenu(!showProfileMenu)}>
              <div style={styles.avatar}>
                {user.name?.charAt(0) || 'U'}
              </div>
              <span style={styles.userName}>{user.name?.split(' ')[0]}</span>
              
              {showProfileMenu && (
                <div style={styles.profileMenu}>
                  <div style={styles.menuItem} onClick={() => setEditingEmergencyContacts(!editingEmergencyContacts)}>
                    <FaUser size={12} /> {editingEmergencyContacts ? 'Hide safety contacts' : 'Safety contacts'}
                  </div>
                  {editingEmergencyContacts && (
                    <div style={{ padding: '8px 12px', width: 290 }} onClick={(event) => event.stopPropagation()}>
                      <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }}>Emergency email addresses</label>
                      <input type="text" autoComplete="email" value={emergencyEmails} onChange={(event) => setEmergencyEmails(event.target.value)} placeholder="family@example.com" style={{ width: '100%', padding: 8, marginBottom: 8, border: '1px solid #d1d5db', borderRadius: 6, boxSizing: 'border-box' }} />
                      <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }}>Emergency phone numbers</label>
                      <input type="tel" inputMode="tel" autoComplete="tel" value={emergencyPhones} onChange={(event) => setEmergencyPhones(event.target.value)} placeholder="+91 98765 43210" style={{ width: '100%', padding: 8, marginBottom: 8, border: '1px solid #d1d5db', borderRadius: 6, boxSizing: 'border-box' }} />
                      <button type="button" onClick={saveEmergencyContacts} disabled={contactsSaving} style={{ ...styles.navBtnPrimary, width: '100%', opacity: contactsSaving ? 0.7 : 1 }}>{contactsSaving ? 'Saving…' : 'Save contacts'}</button>
                      {contactsNotice && <small role="status" style={{ display: 'block', marginTop: 6 }}>{contactsNotice}</small>}
                      <small style={{ display: 'block', marginTop: 4, color: '#6b7280' }}>Email alerts use Brevo. SMS alerts need Brevo SMS configured on the server.</small>
                    </div>
                  )}
                  <div style={styles.menuItem} onClick={handleLogout}>
                    <FaSignOutAlt size={12} /> Logout
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button 
              style={styles.navBtnPrimary}
              onClick={() => window.location.href = '/login'}
            >
              Sign Up
            </button>
          )}
        </div>
      </nav>

      {/* HERO SECTION */}
      <div style={styles.hero}>
        <div style={styles.heroOverlay}></div>
        <img src={bg} style={styles.bg} alt="background" />

        {/* SEARCH SECTION */}
        <div style={styles.searchSection}>
          <div style={styles.searchContainer}>
            <h1 style={styles.mainTitle}>
              Book a <span style={styles.highlight}>Cab</span> in Seconds
            </h1>
            <p style={styles.subTitle}>Safe, reliable, and affordable rides at your fingertips</p>

            {/* Input Fields */}
            <div style={styles.inputGroup}>
              <div style={styles.inputWrapper}>
                <FaMapMarkerAlt style={styles.inputIcon} />
                <input
                  placeholder="Enter pickup location"
                  style={styles.input}
                  value={pickup}
                  onChange={(e) => {
                    setPickup(e.target.value);
                    setUsingCurrentLocation(false);
                  }}
                />
                <button 
                  onClick={getCurrentLocation}
                  style={styles.locationBtn}
                  disabled={loading}
                >
                  📍 Use Current
                </button>
              </div>

              <div style={styles.inputWrapper}>
                <FaMapMarkerAlt style={{...styles.inputIcon, color: '#f44336'}} />
                <input
                  placeholder="Where to?"
                  style={styles.input}
                  value={drop}
                  onChange={(e) => setDrop(e.target.value)}
                />
              </div>

              {/* Fare Estimate */}
              {showEstimate && estimatedFare && (
                <div style={styles.fareEstimate}>
                  <span>Estimated fare: </span>
                  <strong>₹{estimatedFare}</strong>
                  <span> (may vary)</span>
                </div>
              )}

              <button 
                style={{
                  ...styles.searchBtn,
                  opacity: (!drop || loading) ? 0.7 : 1,
                  cursor: (!drop || loading) ? 'not-allowed' : 'pointer'
                }}
                onClick={handleSearch}
                disabled={!drop || loading}
              >
                {loading ? (
                  <div style={styles.loader}>
                    <div style={styles.spinner}></div>
                    <span>Loading...</span>
                  </div>
                ) : (
                  <>
                    SEARCH CABS
                    <FaArrowRight style={styles.btnIcon} />
                  </>
                )}
              </button>
            </div>

            {/* Safety Badge */}
            <div style={styles.safetyBadge}>
              <FaShieldAlt style={styles.shieldIcon} />
              <span>Your safety is our priority. All drivers are verified.</span>
            </div>
          </div>
        </div>

        {/* FEATURES SECTION */}
        <div style={styles.features}>
          <div style={styles.featureCard}>
            <div style={styles.featureIcon}>🚗</div>
            <h4>50,000+ Rides</h4>
            <p>Rides across cities</p>
          </div>
          <div style={styles.featureCard}>
            <div style={styles.featureIcon}>⭐</div>
            <h4>4.8 Rating</h4>
            <p>From 1M+ happy customers</p>
          </div>
          <div style={styles.featureCard}>
            <div style={styles.featureIcon}>🔒</div>
            <h4>Safe Rides</h4>
            <p>24/7 safety support</p>
          </div>
        </div>
      </div>

      {/* HOW IT WORKS SECTION */}
      <div style={styles.howItWorks}>
        <h2 style={styles.sectionTitle}>How It <span style={styles.highlight}>Works</span></h2>
        <div style={styles.steps}>
          <div style={styles.step}>
            <div style={styles.stepNumber}>1</div>
            <h4>Enter Location</h4>
            <p>Choose pickup and drop location</p>
          </div>
          <div style={styles.step}>
            <div style={styles.stepNumber}>2</div>
            <h4>Choose Cab</h4>
            <p>Select from available cabs</p>
          </div>
          <div style={styles.step}>
            <div style={styles.stepNumber}>3</div>
            <h4>Enjoy Ride</h4>
            <p>Track and reach safely</p>
          </div>
        </div>
      </div>

      {/* FOOTER */}
      <footer style={styles.footer}>
        <div style={styles.footerContainer}>
          <div style={styles.footerSection}>
            <h3 style={styles.footerLogo}>
              <FaCar style={styles.footerIcon} />
              RIDE
            </h3>
            <p style={styles.footerText}>Book cab in seconds, travel in comfort</p>
            <div style={styles.socialLinks}>
              <a href="#" style={styles.socialLink}><FaFacebook /></a>
              <a href="#" style={styles.socialLink}><FaTwitter /></a>
              <a href="#" style={styles.socialLink}><FaInstagram /></a>
            </div>
          </div>

          <div style={styles.footerSection}>
            <h4>Company</h4>
            <a href="#" style={styles.footerLink}>About Us</a>
            <a href="#" style={styles.footerLink}>Careers</a>
            <a href="#" style={styles.footerLink}>Blog</a>
            <a href="#" style={styles.footerLink}>Press</a>
          </div>

          <div style={styles.footerSection}>
            <h4>Support</h4>
            <a href="#" style={styles.footerLink}>Help Center</a>
            <a href="#" style={styles.footerLink}>Safety</a>
            <a href="#" style={styles.footerLink}>Terms</a>
            <a href="#" style={styles.footerLink}>Privacy</a>
          </div>

          <div style={styles.footerSection}>
            <h4>Contact</h4>
            <p style={styles.contactInfo}>
              <FaPhone style={styles.contactIcon} /> 1800-123-4567
            </p>
            <p style={styles.contactInfo}>
              <FaEnvelope style={styles.contactIcon} /> support@ride.com
            </p>
          </div>
        </div>

        <div style={styles.footerBottom}>
          <p>© 2026 Ride App. All rights reserved. Made with ❤️ for better travel</p>
        </div>
      </footer>
    </div>
  );
}

// ============== STYLES ==============
const styles = {
  container: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  },
  navbar: {
    background: "rgba(0,0,0,0.95)",
    color: "white",
    padding: "15px 50px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    backdropFilter: "blur(10px)"
  },
  navLeft: {
    display: "flex",
    alignItems: "center",
    cursor: 'pointer'
  },
  logo: {
    margin: 0,
    fontSize: "1.8rem",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    background: "linear-gradient(45deg, #fff, #4CAF50)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent"
  },
  logoIcon: {
    color: "#4CAF50",
    fontSize: "2rem"
  },
  navRight: {
    display: "flex",
    gap: "15px",
    alignItems: "center",
    position: 'relative'
  },
  navBtn: {
    padding: "8px 20px",
    border: "none",
    background: "transparent",
    color: "white",
    fontSize: "1rem",
    cursor: "pointer",
    borderRadius: "20px",
    transition: "all 0.3s"
  },
  navBtnPrimary: {
    padding: "8px 25px",
    border: "none",
    background: "#4CAF50",
    color: "white",
    fontSize: "1rem",
    cursor: "pointer",
    borderRadius: "20px",
    fontWeight: "bold",
    transition: "all 0.3s"
  },
  userProfile: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    cursor: 'pointer',
    padding: '5px 12px',
    borderRadius: '30px',
    background: 'rgba(255,255,255,0.1)',
    position: 'relative'
  },
  avatar: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    background: '#4CAF50',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 'bold',
    fontSize: '16px'
  },
  userName: {
    color: 'white',
    fontSize: '14px',
    fontWeight: '500'
  },
  profileMenu: {
    position: 'absolute',
    top: '45px',
    right: 0,
    background: 'white',
    borderRadius: '8px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    padding: '8px 0',
    minWidth: '150px',
    zIndex: 1001
  },
  menuItem: {
    padding: '10px 15px',
    color: '#333',
    fontSize: '14px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    cursor: 'pointer',
    transition: 'background 0.2s'
  },
  hero: {
    position: "relative",
    minHeight: "100vh"
  },
  heroOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: "linear-gradient(135deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0.4) 100%)",
    zIndex: 1
  },
  bg: {
    width: "100%",
    height: "100vh",
    objectFit: "cover",
    position: "absolute",
    top: 0,
    left: 0,
    zIndex: 0
  },
  searchSection: {
    position: "relative",
    zIndex: 2,
    padding: "100px 50px 50px",
    maxWidth: "1200px",
    margin: "0 auto"
  },
  searchContainer: {
    background: "white",
    padding: "40px",
    borderRadius: "20px",
    boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
    maxWidth: "600px"
  },
  mainTitle: {
    fontSize: "2.8rem",
    margin: "0 0 10px",
    color: "#333",
    lineHeight: "1.2"
  },
  highlight: {
    color: "#4CAF50",
    borderBottom: "3px solid #4CAF50"
  },
  subTitle: {
    fontSize: "1.1rem",
    color: "#666",
    marginBottom: "30px"
  },
  inputGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "15px"
  },
  inputWrapper: {
    position: "relative",
    width: "100%"
  },
  inputIcon: {
    position: "absolute",
    left: "15px",
    top: "50%",
    transform: "translateY(-50%)",
    color: "#4CAF50",
    fontSize: "1.2rem",
    zIndex: 1
  },
  input: {
    width: "100%",
    padding: "15px 45px",
    border: "2px solid #eee",
    borderRadius: "12px",
    fontSize: "1rem",
    transition: "all 0.3s",
    boxSizing: "border-box"
  },
  locationBtn: {
    position: "absolute",
    right: "10px",
    top: "50%",
    transform: "translateY(-50%)",
    background: "#4CAF50",
    color: "white",
    border: "none",
    padding: "8px 15px",
    borderRadius: "20px",
    cursor: "pointer",
    fontSize: "0.9rem",
    fontWeight: "bold",
    transition: "all 0.3s"
  },
  fareEstimate: {
    marginTop: '10px',
    padding: '12px',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    borderRadius: '10px',
    textAlign: 'center',
    fontSize: '1rem',
    animation: 'slideUp 0.3s ease'
  },
  searchBtn: {
    background: "#4CAF50",
    color: "white",
    padding: "18px",
    border: "none",
    borderRadius: "12px",
    fontSize: "1.2rem",
    fontWeight: "bold",
    cursor: "pointer",
    transition: "all 0.3s",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    marginTop: "10px"
  },
  btnIcon: {
    fontSize: "1.2rem"
  },
  loader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px'
  },
  spinner: {
    width: '20px',
    height: '20px',
    border: '2px solid rgba(255,255,255,0.3)',
    borderTop: '2px solid white',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite'
  },
  safetyBadge: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    marginTop: "20px",
    padding: "10px 15px",
    background: "#f5f5f5",
    borderRadius: "10px",
    color: "#666",
    fontSize: "0.9rem"
  },
  shieldIcon: {
    color: "#4CAF50",
    fontSize: "1.2rem"
  },
  features: {
    position: "relative",
    zIndex: 2,
    display: "flex",
    justifyContent: "center",
    gap: "30px",
    padding: "0 50px 50px",
    maxWidth: "1200px",
    margin: "0 auto"
  },
  featureCard: {
    background: "white",
    padding: "30px",
    borderRadius: "15px",
    textAlign: "center",
    flex: 1,
    maxWidth: "250px",
    boxShadow: "0 10px 30px rgba(0,0,0,0.1)",
    transition: "all 0.3s"
  },
  featureIcon: {
    fontSize: "3rem",
    marginBottom: "15px"
  },
  howItWorks: {
    padding: "80px 50px",
    background: "#f9f9f9",
    textAlign: "center"
  },
  sectionTitle: {
    fontSize: "2.5rem",
    marginBottom: "50px",
    color: "#333"
  },
  steps: {
    display: "flex",
    justifyContent: "center",
    gap: "50px",
    maxWidth: "1000px",
    margin: "0 auto"
  },
  step: {
    flex: 1,
    textAlign: "center",
    padding: "30px",
    background: "white",
    borderRadius: "15px",
    boxShadow: "0 5px 20px rgba(0,0,0,0.05)"
  },
  stepNumber: {
    width: "50px",
    height: "50px",
    background: "#4CAF50",
    color: "white",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "1.5rem",
    fontWeight: "bold",
    margin: "0 auto 20px"
  },
  footer: {
    background: "#111",
    color: "white",
    padding: "60px 50px 20px"
  },
  footerContainer: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "40px",
    maxWidth: "1200px",
    margin: "0 auto"
  },
  footerSection: {
    display: "flex",
    flexDirection: "column",
    gap: "10px"
  },
  footerLogo: {
    fontSize: "1.8rem",
    margin: "0 0 15px",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    color: "#4CAF50"
  },
  footerIcon: {
    fontSize: "2rem"
  },
  footerText: {
    color: "#999",
    lineHeight: "1.6",
    marginBottom: "15px"
  },
  socialLinks: {
    display: "flex",
    gap: "15px"
  },
  socialLink: {
    color: "#999",
    fontSize: "1.2rem",
    transition: "color 0.3s",
    textDecoration: "none"
  },
  footerLink: {
    color: "#999",
    textDecoration: "none",
    fontSize: "0.95rem",
    transition: "color 0.3s"
  },
  contactInfo: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    color: "#999",
    margin: "5px 0"
  },
  contactIcon: {
    color: "#4CAF50"
  },
  footerBottom: {
    textAlign: "center",
    paddingTop: "40px",
    marginTop: "40px",
    borderTop: "1px solid #333",
    color: "#666"
  }
};

// Add animations
const style = document.createElement('style');
style.textContent = `
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  
  @keyframes slideUp {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  
  button:hover {
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(0,0,0,0.2);
  }
  
  .menuItem:hover {
    background: #f5f5f5;
  }
`;
document.head.appendChild(style);

export default Home;
