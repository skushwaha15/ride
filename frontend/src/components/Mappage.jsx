import React, { useRef, useState, useEffect } from "react";
import FreeMap from "./FreeMap";
import Driver from "./driver";
import Book from "./book";
import RideChat from "./RideChat";
import { FaArrowLeft, FaComment, FaMapMarkerAlt, FaCar, FaClock, FaShareAlt, FaExclamationTriangle, FaStar } from "react-icons/fa";
import { useNavigate, useLocation } from "react-router-dom";
import io from "socket.io-client";
import axios from "axios";
import "./MapPage.css";

const API_URL = window.location.hostname === "localhost"
  ? "http://localhost:10000"
  : "https://ride-backend-w2o0.onrender.com";

function MapPage() {
  const [fare, setFare] = useState(0);
  const [showBooking, setShowBooking] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [pickupCoords, setPickupCoords] = useState(null);
  const [dropCoords, setDropCoords] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tripDistance, setTripDistance] = useState(null);
  const [tripDuration, setTripDuration] = useState(null);
  const [socket, setSocket] = useState(null);
  const [userId, setUserId] = useState("");
  const [currentRide, setCurrentRide] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [routeMessage, setRouteMessage] = useState("");
  const [rideNotice, setRideNotice] = useState("");
  const [rideOtp, setRideOtp] = useState(null);
  const [shareLink, setShareLink] = useState('');
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [safetyNotice, setSafetyNotice] = useState('');
  const [riderRating, setRiderRating] = useState(0);
  const [riderReview, setRiderReview] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [safetyEmailContact, setSafetyEmailContact] = useState('');
  const [safetyPhoneContact, setSafetyPhoneContact] = useState('');
  const [contactsSaving, setContactsSaving] = useState(false);
  
  // Driver tracking states
  const [driverLocation, setDriverLocation] = useState(null);
  const [etaToPickup, setEtaToPickup] = useState(null);
  const [driverDistance, setDriverDistance] = useState(null);
  const [showDriverMap, setShowDriverMap] = useState(false);
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const paymentRedirectStarted = useRef(false);

  const navigate = useNavigate();
  const location = useLocation();

  // Calculate distance between two coordinates in km
  const calculateDistance = (lat1, lng1, lat2, lng2) => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng/2) * Math.sin(dLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  // Calculate ETA based on distance (assuming average speed of 30 km/h in city)
  const calculateETA = (distanceKm) => {
    const avgSpeedKmph = 30;
    const timeHours = distanceKm / avgSpeedKmph;
    const timeMinutes = Math.ceil(timeHours * 60);
    return timeMinutes;
  };

  // Request driver location
  const requestDriverLocation = () => {
    if (socket && currentRide?._id && !isFetchingLocation) {
      setIsFetchingLocation(true);
      console.log("Requesting driver location for ride:", currentRide._id);
      socket.emit("request-driver-location", { rideId: currentRide._id });
      
      // Set timeout to reset fetching state
      setTimeout(() => setIsFetchingLocation(false), 5000);
    }
  };

  // Toggle driver map view
  const toggleDriverMap = () => {
    if (!driverLocation) {
      requestDriverLocation();
    }
    setShowDriverMap(!showDriverMap);
  };

  const handleResetTrip = () => {
    navigate("/");
  };

  const toggleChat = () => {
    setShowChat(!showChat);
  };

  const createShareLink = async () => {
    if (!currentRide?._id) return;
    setSafetyBusy(true);
    setSafetyNotice('');
    try {
      const response = await axios.post(`${API_URL}/api/rides/${currentRide._id}/share`, { userId });
      const link = `${window.location.origin}/track/${response.data.shareToken}`;
      setShareLink(link);
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(link);
        setSafetyNotice('Tracking link copied. It expires in 4 hours or when the ride ends.');
      } catch (clipboardError) {
        setSafetyNotice('Tracking link is ready. Copy it from the field below.');
      }
    } catch (error) {
      setSafetyNotice(error.response?.data?.error || 'Could not create the tracking link.');
    } finally {
      setSafetyBusy(false);
    }
  };

  useEffect(() => {
    const account = JSON.parse(localStorage.getItem('user') || 'null');
    if (!account?._id) return;
    axios.get(`${API_URL}/api/users/${account._id}/emergency-contacts`).then(({ data }) => {
      setSafetyEmailContact((data.emergencyContacts?.emails || []).join(', '));
      setSafetyPhoneContact((data.emergencyContacts?.phones || []).join(', '));
    }).catch(() => {});
  }, [userId]);

  const saveRideSafetyContacts = async () => {
    const account = JSON.parse(localStorage.getItem('user') || 'null');
    if (!account?._id) {
      setSafetyNotice('Sign in to save emergency contacts.');
      return;
    }
    const emails = safetyEmailContact.split(/[,;\n]+/).map((value) => value.trim()).filter(Boolean);
    const phones = safetyPhoneContact.split(/[,;\n]+/).map((value) => {
      const phone = value.trim();
      const digits = phone.replace(/\D/g, '');
      return phone.startsWith('+') ? `+${digits}` : digits;
    }).filter(Boolean);
    if (!emails.length && !phones.length) {
      setSafetyNotice('Enter an emergency email or phone number.');
      return;
    }
    if (emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      setSafetyNotice('Check the emergency email address format.');
      return;
    }
    if (phones.some((phone) => !/^\+?\d{7,15}$/.test(phone))) {
      setSafetyNotice('Enter each phone number with 7 to 15 digits.');
      return;
    }
    setContactsSaving(true);
    setSafetyNotice('Saving emergency contacts…');
    try {
      const { data } = await axios.put(`${API_URL}/api/users/${account._id}/emergency-contacts`, { emails, phones });
      setSafetyEmailContact(data.emergencyContacts.emails.join(', '));
      setSafetyPhoneContact(data.emergencyContacts.phones.join(', '));
      const updatedAccount = { ...account, emergencyContacts: data.emergencyContacts };
      localStorage.setItem('user', JSON.stringify(updatedAccount));
      setSafetyNotice('Emergency contacts saved.');
    } catch (error) {
      setSafetyNotice(error.response?.data?.error || 'Could not save emergency contacts.');
    } finally {
      setContactsSaving(false);
    }
  };

  const triggerSOS = async () => {
    if (!currentRide?._id) return;
    if (!navigator.geolocation) {
      setSafetyNotice('This device cannot provide your current location.');
      return;
    }
    setSafetyBusy(true);
    setSafetyNotice('Getting your location…');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const response = await axios.post(`${API_URL}/api/rides/${currentRide._id}/sos`, {
          userId,
          location: { lat: coords.latitude, lng: coords.longitude }
        });
        setSafetyNotice(`Emergency alert sent to ${response.data.delivered} contact(s).`);
      } catch (error) {
        const details = error.response?.data?.details;
        setSafetyNotice(details?.length
          ? `${error.response?.data?.error}: ${details.join('; ')}`
          : error.response?.data?.error || 'Could not send the emergency alert.');
      } finally {
        setSafetyBusy(false);
      }
    }, () => {
      setSafetyNotice('Location permission is needed to send an SOS alert.');
      setSafetyBusy(false);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  };

  const submitRiderRating = async () => {
    if (!riderRating || !currentRide?._id) return;
    setRatingBusy(true);
    try {
      const response = await axios.post(`${API_URL}/api/rides/${currentRide._id}/rating`, {
        participantType: 'rider', participantId: userId, rating: riderRating, review: riderReview
      });
      setCurrentRide(response.data.ride);
      setRideNotice('Thanks for rating your driver.');
    } catch (error) {
      setRideNotice(error.response?.data?.error || 'Could not submit your rating.');
    } finally {
      setRatingBusy(false);
    }
  };

  const startPostRideStripePayment = async (ride) => {
    if (paymentRedirectStarted.current || !ride?._id) return;
    if (ride.paymentTiming !== "POSTPAID" || ride.paymentMethod !== "CARD" || ride.paymentStatus === "COMPLETED") {
      return;
    }

    paymentRedirectStarted.current = true;
    setRideNotice("Ride completed. Opening Stripe payment...");

    const pendingPayment = {
      ride,
      pickupLocation: pickupCoords || ride.pickupLocation,
      dropLocation: dropCoords || ride.dropLocation
    };
    localStorage.setItem("pendingUserPostpaidRidePayment", JSON.stringify(pendingPayment));

    try {
      const paymentRes = await axios.post(`${API_URL}/api/payments/create-checkout-session`, {
        rideId: ride._id,
        amount: ride.fare,
        userId: ride.userId,
        driverId: ride.driverId
      });

      if (!paymentRes.data.url) {
        throw new Error("Stripe checkout URL was not returned");
      }

      window.location.assign(paymentRes.data.url);
    } catch (error) {
      paymentRedirectStarted.current = false;
      setRideNotice(error.response?.data?.error || error.message || "Could not open Stripe payment.");
    }
  };

  useEffect(() => {
    const pickup = location.state?.pickupLocation;
    const drop = location.state?.dropLocation;
    const pickupAddress = location.state?.pickupAddress;
    const dropAddress = location.state?.dropAddress;
    const paymentRide = location.state?.paymentRide;
    const paymentMessage = location.state?.paymentMessage;

    if (pickup && drop) {
      setPickupCoords({
        ...pickup,
        address: pickup.address || pickupAddress || "Current location"
      });
      setDropCoords({
        ...drop,
        address: drop.address || dropAddress || "Destination"
      });

      if (paymentRide) {
        setCurrentRide(paymentRide);
        localStorage.setItem("currentRideId", paymentRide._id);
      }

      if (paymentMessage) {
        setRouteMessage(paymentMessage);
      }
    } else {
      alert("Please select pickup and drop first");
      navigate("/");
    }

    setLoading(false);
  }, [location.state, navigate]);

  useEffect(() => {
    const signedInUser = JSON.parse(localStorage.getItem('user') || 'null');
    let savedUserId = signedInUser?._id || localStorage.getItem("userId");
    if (!savedUserId) {
      savedUserId = "user_" + Date.now();
      localStorage.setItem("userId", savedUserId);
    }
    setUserId(savedUserId);

    const newSocket = io(API_URL, {
      transports: ["websocket"],
      reconnection: true
    });

    newSocket.on("connect", () => {
      console.log("Socket connected");
      newSocket.emit("register-user", savedUserId);
    });

    newSocket.on("ride-accepted", (data) => {
      setCurrentRide((ride) => {
        const activeRideId = ride?._id || localStorage.getItem("currentRideId");
        if (String(data.rideId) !== String(activeRideId)) return ride;
        return data.ride || { ...ride, driverId: data.driverId, status: data.status };
      });
    });

    newSocket.on("ride-status-updated", (data) => {
      setCurrentRide((ride) => {
        const activeRideId = ride?._id || localStorage.getItem("currentRideId");
        if (String(data.rideId) !== String(activeRideId)) return ride;

        if (data.status === "ARRIVING") {
          setRideNotice("Your driver has arrived at the pickup location.");
        } else if (data.status === "STARTED") {
          setRideNotice("Your ride has started. Enjoy your journey.");
          setRideOtp(null);
        } else if (data.status === "COMPLETED") {
          const updatedRide = data.ride || { ...ride, status: data.status };
          if (updatedRide.paymentTiming === "POSTPAID" && updatedRide.paymentMethod === "CARD" && updatedRide.paymentStatus !== "COMPLETED") {
            startPostRideStripePayment(updatedRide);
          } else {
            setRideNotice("Your ride is completed. Thank you for riding with us.");
          }
          setRideOtp(null);
        } else if (data.status === "CANCELLED") {
          setRideNotice("This ride was cancelled.");
          setRideOtp(null);
        }

        return data.ride || { ...ride, status: data.status };
      });
    });

    newSocket.on('ride-rating-submitted', (data) => {
      const activeRideId = localStorage.getItem('currentRideId');
      if (String(data.rideId) !== String(activeRideId)) return;
      setCurrentRide(data.ride);
      if (data.participantType === 'rider') setRideNotice('Your driver rated this ride.');
    });

    newSocket.on("ride-otp", (data) => {
      const activeRideId = localStorage.getItem("currentRideId");
      const isCurrentRide = !data.rideId || String(data.rideId) === String(activeRideId);
      const isCurrentUser = !data.userId || String(data.userId) === String(savedUserId);

      if (!isCurrentRide || !isCurrentUser) return;

      setRideOtp(data.otp);
      setRideNotice("Share this OTP with your driver to start the ride.");
    });

    // Listen for driver location updates
    newSocket.on("driver-location", (data) => {
      console.log("Received driver location:", data);
      if (data.location && data.location.lat && data.location.lng) {
        setDriverLocation(data.location);
        
        // Calculate distance and ETA to pickup
        if (pickupCoords && pickupCoords.lat && pickupCoords.lng) {
          const distance = calculateDistance(
            data.location.lat,
            data.location.lng,
            pickupCoords.lat,
            pickupCoords.lng
          );
          setDriverDistance(distance);
          const eta = calculateETA(distance);
          setEtaToPickup(eta);
          console.log(`Driver distance: ${distance.toFixed(2)}km, ETA: ${eta} minutes`);
        }
      }
      setIsFetchingLocation(false);
    });

    setSocket(newSocket);

    return () => {
      newSocket.off("ride-status-updated");
      newSocket.off("ride-otp");
      newSocket.off("driver-location");
      newSocket.off("ride-accepted");
      newSocket.off("ride-rating-submitted");
      newSocket.close();
    };
  }, [pickupCoords]); // Re-run when pickupCoords changes

  // Request driver location periodically when ride is active
  useEffect(() => {
    if (currentRide && (currentRide.status === "ACCEPTED" || currentRide.status === "ARRIVING")) {
      // Initial request
      requestDriverLocation();
      
      // Set up interval to request location every 10 seconds
      const interval = setInterval(() => {
        requestDriverLocation();
      }, 10000);
      
      return () => clearInterval(interval);
    } else {
      // Clear driver location when ride is not active
      setDriverLocation(null);
      setEtaToPickup(null);
      setDriverDistance(null);
      setShowDriverMap(false);
    }
  }, [currentRide?.status, currentRide?._id]);

  if (loading) {
    return <p>Loading...</p>;
  }

  return (
    <div className="map-page" style={styles.container}>
      {/* HEADER */}
      <div className="map-page-header" style={styles.header}>
        <FaArrowLeft
          style={styles.backIcon}
          onClick={() => navigate("/")}
        />
        <h2>Choose your ride</h2>
        <button 
          onClick={handleResetTrip}
          style={styles.resetButton}
        >
          Reset Trip
        </button>
      </div>

      {/* MAIN LEFT RIGHT */}
      <div className="map-page-main" style={styles.main}>
        {/* LEFT MAP */}
        <div className="map-page-map" style={styles.mapSide}>
          <FreeMap
            setFare={setFare}
            pickupLocation={pickupCoords}
            dropLocation={dropCoords}
            setTripDistance={setTripDistance}
            setTripDuration={setTripDuration}
            driverLocation={showDriverMap ? driverLocation : null}
            showDriverMarker={showDriverMap}
          />
        </div>

        {/* RIGHT DRIVER LIST */}
        <div className="map-page-details" style={styles.driverSide}>
          {routeMessage && (
            <div style={styles.routeMessage}>
              {routeMessage}
            </div>
          )}

          {(fare === 0 || tripDistance === null || tripDuration === null) &&
            <p>Calculating trip details...</p>
          }

          {fare > 0 && tripDistance !== null && tripDuration !== null && !showBooking && !currentRide && (
            <Driver
              fare={fare}
              onBook={(vehicle) => {
                setSelectedVehicle(vehicle);
                setShowBooking(true);
              }}
              pickupLocation={pickupCoords}
              dropLocation={dropCoords}
              distance={tripDistance}
              duration={tripDuration}
            />
          )}

          {currentRide && (
            <div style={styles.activeRideCard}>
              <div style={styles.activeRideHeader}>
                <h3 style={styles.activeRideTitle}>Your ride</h3>
                <button 
                  onClick={toggleChat}
                  style={styles.chatButton}
                >
                  <FaComment style={styles.chatIcon} />
                  {showChat ? "Hide Chat" : "Open Chat"}
                </button>
              </div>
              
              <p style={styles.activeRideText}>
                Status: <strong style={getStatusStyle(currentRide.status)}>
                  {currentRide.status || "SEARCHING"}
                </strong>
              </p>

              {rideNotice && (
                <div style={styles.rideNotice}>
                  {rideNotice}
                </div>
              )}

              {rideOtp && (
                <div style={styles.otpCard}>
                  <span style={styles.otpLabel}>Ride OTP</span>
                  <span style={styles.otpValue}>{rideOtp}</span>
                  <span style={styles.otpHint}>Show this code to your driver.</span>
                </div>
              )}
              
              {currentRide.driverName && (
                <>
                  <p style={styles.activeRideText}>
                    Driver: <strong>{currentRide.driverName}</strong>
                    {currentRide.vehicleNumber ? ` (${currentRide.vehicleNumber})` : ""}
                  </p>
                  <p style={styles.activeRideText}>
                    Vehicle: <strong>{currentRide.vehicleType}</strong>
                  </p>
                </>
              )}

              {['ACCEPTED', 'ARRIVING', 'STARTED'].includes(currentRide.status) && (
                <section className="ride-safety-actions" aria-label="Ride safety actions">
                  <h4>Ride safety</h4>
                  <div className="ride-safety-buttons">
                    <button type="button" onClick={createShareLink} disabled={safetyBusy}>
                      <FaShareAlt /> {safetyBusy ? 'Please wait…' : 'Share live ride'}
                    </button>
                    <button type="button" className="ride-sos-button" onClick={triggerSOS} disabled={safetyBusy}>
                      <FaExclamationTriangle /> SOS
                    </button>
                  </div>
                  {shareLink && <input className="ride-share-link" readOnly value={shareLink} onFocus={(event) => event.target.select()} aria-label="Live tracking link" />}
                  {safetyNotice && <p role="status">{safetyNotice}</p>}
                  <details className="ride-emergency-contacts">
                    <summary>Set or update emergency contacts</summary>
                    <label>Email addresses</label>
                    <input type="text" autoComplete="email" value={safetyEmailContact} onChange={(event) => setSafetyEmailContact(event.target.value)} placeholder="family@example.com" />
                    <label>Phone numbers</label>
                    <input type="tel" inputMode="tel" autoComplete="tel" value={safetyPhoneContact} onChange={(event) => setSafetyPhoneContact(event.target.value)} placeholder="+91 98765 43210" />
                    <button type="button" onClick={saveRideSafetyContacts} disabled={contactsSaving}>{contactsSaving ? 'Saving…' : 'Save contacts'}</button>
                    <small>Email alerts use Brevo. Phone alerts need Brevo SMS configured on the server.</small>
                  </details>
                </section>
              )}

              {/* Driver Tracking Section */}
              {(currentRide.status === "ACCEPTED" || currentRide.status === "ARRIVING") && (
                <div style={styles.driverTrackingSection}>
                  <div style={styles.driverInfoHeader}>
                    <FaCar style={styles.driverIcon} />
                    <span style={styles.driverInfoTitle}>Driver Location</span>
                  </div>
                  
                  {driverLocation ? (
                    <>
                      <div style={styles.etaContainer}>
                        <FaClock style={styles.etaIcon} />
                        <div>
                          <div style={styles.etaLabel}>Estimated arrival at pickup</div>
                          <div style={styles.etaValue}>
                            {etaToPickup !== null ? `${etaToPickup} minutes` : "Calculating..."}
                          </div>
                          {driverDistance !== null && (
                            <div style={styles.distanceValue}>
                              ({driverDistance.toFixed(1)} km away)
                            </div>
                          )}
                        </div>
                      </div>
                      
                      <button 
                        onClick={toggleDriverMap}
                        style={styles.mapButton}
                      >
                        <FaMapMarkerAlt style={styles.mapButtonIcon} />
                        {showDriverMap ? "Hide Driver on Map" : "Show Driver on Map"}
                      </button>
                    </>
                  ) : (
                    <div style={styles.loadingLocation}>
                      <p>Fetching driver location...</p>
                      <button 
                        onClick={requestDriverLocation}
                        style={styles.refreshButton}
                        disabled={isFetchingLocation}
                      >
                        {isFetchingLocation ? "Fetching..." : "Refresh Location"}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {currentRide.status === "SEARCHING" && (
                <p style={styles.activeRideHint}>Waiting for the driver to accept.</p>
              )}
              
              {currentRide.status === "STARTED" && (
                <p style={styles.activeRideHint}>Ride in progress. Enjoy your journey!</p>
              )}
              
              {currentRide.status === "COMPLETED" && (
                <>
                  <p style={styles.activeRideHint}>Ride completed. Thank you for riding with us!</p>
                  {currentRide.riderFeedback?.rating ? (
                    <p className="ride-rating-submitted">Your rating: {currentRide.riderFeedback.rating} / 5</p>
                  ) : (
                    <section className="ride-rating-form">
                      <h4><FaStar /> Rate your driver</h4>
                      <div className="ride-rating-stars" role="radiogroup" aria-label="Driver rating">
                        {[1, 2, 3, 4, 5].map((score) => (
                          <button key={score} type="button" aria-label={`${score} star${score > 1 ? 's' : ''}`} aria-checked={riderRating === score} role="radio" onClick={() => setRiderRating(score)}>{score <= riderRating ? '★' : '☆'}</button>
                        ))}
                      </div>
                      <textarea value={riderReview} onChange={(event) => setRiderReview(event.target.value)} maxLength={1000} placeholder="Add a review (optional)" />
                      <button type="button" onClick={submitRiderRating} disabled={!riderRating || ratingBusy}>{ratingBusy ? 'Submitting…' : 'Submit rating'}</button>
                    </section>
                  )}
                  {currentRide.driverFeedback?.rating && (
                    <p className="ride-rating-submitted">Your rider rating: {currentRide.driverFeedback.rating} / 5</p>
                  )}
                </>
              )}
              
              {/* Chat Section */}
              {showChat && (
                <div style={styles.chatContainer}>
                  <RideChat
                    socket={socket}
                    ride={currentRide}
                    participantId={userId}
                    participantType="user"
                    participantName="Rider"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BOOKING POPUP */}
      {showBooking && (
        <Book
          fare={selectedVehicle?.selectedFare || fare}
          vehicle={selectedVehicle}
          driver={selectedVehicle}
          pickupLocation={pickupCoords}
          dropLocation={dropCoords}
          distance={tripDistance}
          duration={tripDuration}
          onClose={() => setShowBooking(false)}
          onRideRequested={(ride) => {
            console.log("Ride requested:", ride);
            setCurrentRide(ride);
            setShowBooking(false);
            setShowChat(false);
          }}
        />
      )}
    </div>
  );
}

const getStatusStyle = (status) => {
  switch(status) {
    case "ACCEPTED":
      return { color: "#4CAF50" };
    case "ARRIVING":
      return { color: "#FF9800" };
    case "STARTED":
      return { color: "#2196F3" };
    case "COMPLETED":
      return { color: "#9E9E9E" };
    default:
      return { color: "#FF5722" };
  }
};

const styles = {
  container: {
    height: "100vh",
    display: "flex",
    flexDirection: "column"
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "15px",
    background: "white",
    boxShadow: "0 2px 10px rgba(0,0,0,0.1)"
  },
  backIcon: {
    fontSize: "20px",
    cursor: "pointer",
    marginRight: "10px"
  },
  resetButton: {
    padding: "8px 15px",
    background: "#f44336",
    color: "white",
    border: "none",
    borderRadius: "5px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "bold"
  },
  main: {
    flex: 1,
    display: "flex"
  },
  mapSide: {
    width: "50%",
    height: "100%"
  },
  driverSide: {
    width: "50%",
    background: "white",
    padding: "20px",
    overflowY: "auto"
  },
  activeRideCard: {
    marginTop: "18px",
    padding: "16px",
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    background: "#f9fafb"
  },
  activeRideHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "8px"
  },
  activeRideTitle: {
    margin: "0",
    fontSize: "18px"
  },
  activeRideText: {
    margin: "6px 0",
    color: "#374151"
  },
  activeRideHint: {
    margin: "8px 0 0",
    color: "#6b7280",
    fontSize: "14px"
  },
  chatButton: {
    padding: "6px 12px",
    background: "#4CAF50",
    color: "white",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "bold",
    display: "flex",
    alignItems: "center",
    gap: "5px"
  },
  chatIcon: {
    fontSize: "12px"
  },
  chatContainer: {
    marginTop: "12px",
    borderTop: "1px solid #e5e7eb",
    paddingTop: "12px"
  },
  // Driver tracking styles
  driverTrackingSection: {
    marginTop: "12px",
    padding: "12px",
    background: "#f0f9ff",
    borderRadius: "8px",
    border: "1px solid #bae6fd"
  },
  driverInfoHeader: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    marginBottom: "12px"
  },
  driverIcon: {
    color: "#2563eb",
    fontSize: "16px"
  },
  driverInfoTitle: {
    fontWeight: "bold",
    color: "#1e40af",
    fontSize: "14px"
  },
  etaContainer: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    marginBottom: "12px",
    padding: "10px",
    background: "white",
    borderRadius: "8px"
  },
  etaIcon: {
    color: "#f59e0b",
    fontSize: "20px",
    marginTop: "2px"
  },
  etaLabel: {
    fontSize: "11px",
    color: "#6b7280",
    textTransform: "uppercase",
    letterSpacing: "0.5px"
  },
  etaValue: {
    fontSize: "20px",
    fontWeight: "bold",
    color: "#1f2937"
  },
  distanceValue: {
    fontSize: "12px",
    color: "#6b7280",
    marginTop: "2px"
  },
  mapButton: {
    width: "100%",
    padding: "10px",
    background: "#3b82f6",
    color: "white",
    border: "none",
    borderRadius: "8px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "bold",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    marginTop: "8px"
  },
  mapButtonIcon: {
    fontSize: "14px"
  },
  loadingLocation: {
    textAlign: "center",
    padding: "10px"
  },
  refreshButton: {
    marginTop: "8px",
    padding: "6px 12px",
    background: "#6b7280",
    color: "white",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "12px"
  },
  routeMessage: {
    marginBottom: "14px",
    padding: "12px",
    background: "#ecfdf5",
    border: "1px solid #a7f3d0",
    borderRadius: "8px",
    color: "#047857",
    fontSize: "14px",
    fontWeight: "600"
  },
  rideNotice: {
    margin: "12px 0",
    padding: "12px",
    background: "#fff7ed",
    border: "1px solid #fed7aa",
    borderRadius: "8px",
    color: "#9a3412",
    fontSize: "14px",
    fontWeight: "600"
  },
  otpCard: {
    margin: "12px 0",
    padding: "16px",
    background: "#f0fdf4",
    border: "1px solid #bbf7d0",
    borderRadius: "10px",
    textAlign: "center"
  },
  otpLabel: {
    display: "block",
    color: "#166534",
    fontSize: "12px",
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: "0.5px"
  },
  otpValue: {
    display: "block",
    margin: "8px 0",
    color: "#14532d",
    fontSize: "34px",
    fontWeight: "800",
    letterSpacing: "8px"
  },
  otpHint: {
    display: "block",
    color: "#15803d",
    fontSize: "13px"
  }
};

export default MapPage;
