// --- 1. Firebase Configuration ---
const firebaseConfig = {
  apiKey: "AIzaSyCAJRlmCaLDz9O4MjalcFbOaWmrjLKxmnk",
  authDomain: "webapp-attendance-system.firebaseapp.com",
  projectId: "webapp-attendance-system",
  storageBucket: "webapp-attendance-system.appspot.com",
  messagingSenderId: "999168802007",
  appId: "1:999168802007:web:c021e6fbade4ed63954492"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// --- 2. Helper Function for Geofencing ---
const getDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3;
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
};

// --- 3. Main Logic: Run after HTML is loaded ---
document.addEventListener('DOMContentLoaded', () => {

    // --- LOGIC FOR THE USER PAGE (index.html) ---
    if (document.getElementById('attendance-form')) {
        const eventSelect = document.getElementById('event-select');
        const attendanceForm = document.getElementById('attendance-form');
        const messageArea = document.getElementById('message-area');
        let activeEvents = [];

        const populateActiveEvents = async () => {
            const now = firebase.firestore.Timestamp.now();
            const eventsRef = db.collection('events');
            const q = eventsRef.where('endTime', '>', now);

            try {
                const querySnapshot = await q.get();
                eventSelect.innerHTML = '<option value="" disabled selected>-- Select an Event --</option>';
                querySnapshot.forEach((doc) => {
                    const event = { id: doc.id, ...doc.data() };
                    if (event.startTime.toMillis() <= now.toMillis()) {
                        activeEvents.push(event);
                        const option = document.createElement('option');
                        option.value = event.id;
                        option.textContent = event.eventName;
                        eventSelect.appendChild(option);
                    }
                });
                if (activeEvents.length === 0) {
                     eventSelect.innerHTML = '<option value="" disabled selected>No active events right now</option>';
                }
            } catch (error) {
                console.error("Error fetching events:", error);
                eventSelect.innerHTML = '<option value="" disabled selected>Could not load events</option>';
            }
        };

        populateActiveEvents();

        attendanceForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const selectedEventId = eventSelect.value;
            const event = activeEvents.find(ev => ev.id === selectedEventId);
            const submitBtn = document.getElementById('submit-btn');

            if (!event) {
                messageArea.textContent = 'Please select a valid event.';
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'Submitting...';
            messageArea.textContent = '';
            messageArea.style.color = 'red';
            
            // --- NEW (Step 1): One-per-device check using Local Storage ---
            const storageKey = `attendanceSubmitted_${selectedEventId}`;
            if (localStorage.getItem(storageKey)) {
                messageArea.textContent = 'Error: Attendance has already been submitted from this device for this event.';
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Attendance';
                return;
            }
            // --- END OF NEW CODE ---

            const currentTime = new Date();
            if (currentTime < event.startTime.toDate() || currentTime > event.endTime.toDate()) {
                messageArea.textContent = 'Error: This event is no longer active for attendance.';
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Attendance';
                return;
            }

            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    const distance = getDistance(
                        position.coords.latitude, position.coords.longitude,
                        event.location.latitude, event.location.longitude
                    );

                    if (distance > event.radius) {
                        messageArea.textContent = `Error: You are too far from the event location. You are ${Math.round(distance)} meters away.`;
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Submit Attendance';
                        return;
                    }

                    try {
                        const empId = document.getElementById('empId').value;
                        const attendanceDocRef = db.collection('attendance').doc(`${event.id}_${empId}`);

                        await attendanceDocRef.set({
                            eventId: event.id,
                            empId: empId,
                            name: document.getElementById('empName').value,
                            department: document.getElementById('department').value,
                            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                        });

                        // --- NEW (Step 2): Save receipt to Local Storage on success ---
                        localStorage.setItem(storageKey, 'true');
                        // --- END OF NEW CODE ---

                        messageArea.textContent = '✅ Attendance marked successfully!';
                        messageArea.style.color = 'green';

                    } catch (error) {
                         messageArea.textContent = 'Error: You have already marked attendance for this event.';
                         console.error("Firestore write error:", error);
                    } finally {
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Submit Attendance';
                    }
                },
                (error) => {
                    messageArea.textContent = 'Error: Could not get your location. Please enable location services.';
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Submit Attendance';
                }
            );
        });
    }

    // --- LOGIC FOR THE ADMIN PAGE (admin.html) ---
    // No changes are needed for the admin page logic. It is included here for completeness.
    if (document.getElementById('create-event-form')) {
        const createEventForm = document.getElementById('create-event-form');
        const eventMessageArea = document.getElementById('event-message-area');
        const reportEventSelect = document.getElementById('report-event-select');
        const reportForm = document.getElementById('report-form');
        
        const latInput = document.getElementById('latitude');
        const lonInput = document.getElementById('longitude');
        const locationStatus = document.getElementById('location-status');
        
        if (navigator.geolocation) {
            locationStatus.textContent = "Detecting your location...";
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const lat = position.coords.latitude.toFixed(6);
                    const lon = position.coords.longitude.toFixed(6);
                    latInput.value = lat;
                    lonInput.value = lon;
                    locationStatus.textContent = "✅ Location captured successfully!";
                    locationStatus.style.color = "green";
                },
                (error) => {
                    console.error("Geolocation error: ", error);
                    locationStatus.textContent = "Could not detect location. Please enter it manually.";
                    locationStatus.style.color = "red";
                }
            );
        } else {
            locationStatus.textContent = "Geolocation is not supported by this browser.";
        }

        createEventForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const startDateTime = new Date(`${document.getElementById('eventDate').value}T${document.getElementById('startTime').value}`);
            const endDateTime = new Date(`${document.getElementById('eventDate').value}T${document.getElementById('endTime').value}`);

            try {
                await db.collection('events').add({
                    eventName: document.getElementById('eventName').value,
                    eventDate: firebase.firestore.Timestamp.fromDate(new Date(document.getElementById('eventDate').value)),
                    startTime: firebase.firestore.Timestamp.fromDate(startDateTime),
                    endTime: firebase.firestore.Timestamp.fromDate(endDateTime),
                    location: {
                        latitude: parseFloat(document.getElementById('latitude').value),
                        longitude: parseFloat(document.getElementById('longitude').value),
                    },
                    radius: parseInt(document.getElementById('radius').value, 10)
                });
                eventMessageArea.textContent = '✅ Event created successfully!';
                eventMessageArea.style.color = 'green';
                createEventForm.reset();
                populateAllEventsForReport();
            } catch (error) {
                eventMessageArea.textContent = 'Error creating event.';
                eventMessageArea.style.color = 'red';
                console.error("Error adding document: ", error);
            }
        });
        
        const populateAllEventsForReport = async () => {
             try {
                const querySnapshot = await db.collection('events').orderBy('startTime', 'desc').get();
                reportEventSelect.innerHTML = '<option value="" disabled selected>-- Select an Event --</option>';
                querySnapshot.forEach((doc) => {
                    const event = { id: doc.id, ...doc.data() };
                    const option = document.createElement('option');
                    option.value = event.id;
                    option.textContent = `${event.eventName} (${event.eventDate.toDate().toLocaleDateString()})`;
                    reportEventSelect.appendChild(option);
                });
            } catch (error) {
                console.error("Error fetching all events:", error);
            }
        };

        populateAllEventsForReport();

        reportForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const selectedEventId = reportEventSelect.value;
            const selectedEventOption = reportEventSelect.options[reportEventSelect.selectedIndex];
            const eventName = selectedEventOption.text;
            
            if (!selectedEventId) {
                alert("Please select an event to generate a report.");
                return;
            }

            const generateBtn = document.getElementById('generate-report-btn');
            generateBtn.disabled = true;
            generateBtn.textContent = "Generating...";

            try {
                const attendanceQuery = db.collection('attendance').where('eventId', '==', selectedEventId);
                const snapshot = await attendanceQuery.get();

                if (snapshot.empty) {
                    alert("No attendance records found for this event.");
                    return;
                }

                const reportData = {};
                snapshot.forEach(doc => {
                    const record = doc.data();
                    if (!reportData[record.department]) {
                        reportData[record.department] = [];
                    }
                    reportData[record.department].push(record);
                });

                const { jsPDF } = window.jspdf;
                const doc = new jsPDF();
                
                let y = 20;
                doc.setFontSize(18);
                doc.text(`Attendance Report`, 10, y);
                y += 10;
                doc.setFontSize(12);
                doc.text(`Event: ${eventName}`, 10, y);
                y += 20;

                for (const department in reportData) {
                    if (y > 270) {
                        doc.addPage();
                        y = 20;
                    }
                    doc.setFontSize(14);
                    doc.text(department, 10, y);
                    y += 8;
                    doc.setFontSize(10);
                    
                    reportData[department].forEach(attendee => {
                         if (y > 280) {
                            doc.addPage();
                            y = 20;
                        }
                        const text = `- ${attendee.name} (ID: ${attendee.empId}) - Checked in at ${attendee.timestamp.toDate().toLocaleTimeString()}`;
                        doc.text(text, 15, y);
                        y += 7;
                    });
                    y += 5;
                }

                doc.save(`report_${eventName}.pdf`);

            } catch (error) {
                console.error("Error generating report:", error);
                alert("An error occurred while generating the report.");
            } finally {
                generateBtn.disabled = false;
                generateBtn.textContent = "Generate PDF Report";
            }
        });
    }
});