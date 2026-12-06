# RehabBuddy Dashboard Guide

## Overview

RehabBuddy now includes comprehensive, interactive dashboards for both patients and doctors, providing detailed analytics, progress tracking, and insights into rehabilitation progress.

---

## 🏥 Patient Dashboard

### Access
Navigate to **Dashboard** tab from the patient view header.

### Features

#### 1. **Quick Stats Cards**
- **Total Sessions**: Lifetime count of all exercise sessions
- **Completed Today**: Sessions completed on the current day
- **Current Streak**: Consecutive days with completed exercises
- **Average Accuracy**: Overall form accuracy across all sessions

#### 2. **Range of Motion Chart**
- Line chart showing progression of joint movement over the last 7 sessions
- Target line indicating the goal range
- Visual indicator of improvement trends

#### 3. **Pain Trend Tracking**
- Line chart visualizing pain levels before and after exercises
- Helps identify patterns and trigger points
- Color-coded: Green (0-3), Yellow (4-6), Red (7-10)

#### 4. **Weekly Sessions Bar Chart**
- Shows exercise frequency per day of the week
- Helps patients maintain consistent routine
- Visual adherence tracking

#### 5. **Today's Exercise Plan**
- Quick access to assigned exercises
- Shows completion status with checkmarks
- One-click start for each exercise

#### 6. **Circular Progress Indicators (Donuts)**
- **Accuracy Donut**: Visual representation of form quality
- **Pain Level Donut**: Current pain status indicator

#### 7. **Recent Sessions Table**
- Detailed history of last 10 sessions
- Columns: Date, Exercise, Reps, Accuracy, Pain, Status
- Color-coded badges for easy scanning
- Sortable and filterable data

---

## 👨‍⚕️ Doctor Dashboard

### Access
Click **Dashboard** in the doctor sidebar navigation.

### Features

#### 1. **Overview Statistics**
- **Total Patients**: Active patient count
- **On Track**: Patients progressing well
- **Need Review**: Patients requiring attention
- **Alerts**: Critical cases needing immediate review

#### 2. **Patient Adherence Distribution**
- Horizontal bar chart showing adherence categories:
  - Excellent (>90%) - Green
  - Good (75-90%) - Yellow
  - Needs Review (<75%) - Red

#### 3. **Pain Level Distribution**
- Categorizes all patients by pain levels:
  - Low (0-3) - Green
  - Moderate (4-6) - Yellow
  - High (7-10) - Red

#### 4. **Selected Patient Analytics**
When a patient is selected, displays:

- **Progress Trend Chart**: Accuracy percentage over last 10 sessions
- **Pain Trend Chart**: Pain levels tracked over time
- **Weekly Adherence**: Day-by-day session completion

#### 5. **Patient Quick Stats Panel**
Displays detailed metrics for selected patient:
- Total Sessions
- Completed Sessions
- Average Accuracy
- Total Reps
- Latest Pain Level

#### 6. **Patients Requiring Attention List**
- Prioritized list of patients needing review
- Shows adherence and pain levels
- Click to view detailed analytics
- Alert indicators for critical cases

#### 7. **Comprehensive Patients Table**
- All patients with key metrics
- Columns: Patient, Last Session, Adherence, Pain Level, Alerts, Status, Actions
- Color-coded status badges
- Quick access to patient details

#### 8. **Average Adherence Donut**
- Overall practice-wide adherence metric
- Helps track clinic-level performance

---

## 🎨 Visual Design

### Color Coding
- **Green (#146C43)**: Success, on-track, good progress
- **Yellow (#F59E0B)**: Warning, needs attention
- **Red (#DC2626)**: Alert, critical attention needed
- **Blue (#3B82F6)**: Informational
- **Purple (#9333EA)**: Performance metrics
- **Orange (#F97316)**: Goals and targets

### Chart Types

1. **Line Charts**: Trend visualization over time
   - Smooth curves with area fill
   - Grid lines for easy reading
   - Target lines with dashed styling

2. **Bar Charts**: Comparative data display
   - Vertical: Weekly sessions
   - Horizontal: Distribution categories
   - Hover tooltips showing exact values

3. **Donut Charts**: Percentage visualization
   - Large center value display
   - Smooth animations
   - Color-coded based on status

---

## 📊 Data Insights

### For Patients
- **Self-monitoring**: Track own progress independently
- **Motivation**: Visual progress encourages consistency
- **Pain Awareness**: Understand pain patterns
- **Goal Achievement**: Clear targets and progress

### For Doctors
- **At-a-glance Overview**: Quick clinic status
- **Priority Identification**: Find patients needing help
- **Trend Analysis**: Spot patterns in recovery
- **Intervention Timing**: Data-driven treatment adjustments
- **Comparative Analysis**: Compare patient outcomes
- **Resource Allocation**: Prioritize clinical time

---

## 🔄 Real-time Updates

Both dashboards update automatically when:
- New sessions are completed
- Exercise plans are modified
- Pain ratings are recorded
- Adherence metrics change

---

## 📱 Responsive Design

All dashboards are fully responsive:
- **Desktop**: Full feature set with multi-column layouts
- **Tablet**: Optimized 2-column layouts
- **Mobile**: Single-column stacked views

Grid breakpoints:
- Large screens (lg): 3-column layouts
- Medium screens (md): 2-column layouts
- Small screens: Single-column layouts

---

## 🎯 Key Metrics Explained

### Adherence Percentage
```
(Completed Sessions / Scheduled Sessions) × 100
```
- Based on assigned exercise plan
- Calculated over plan duration
- Updated daily

### Accuracy Percentage
```
(Correct Frames / Total Evaluated Frames) × 100
```
- Averaged across all sessions
- Based on pose detection algorithm
- Real-time form feedback

### Pain Trend
- Scale: 0-10 (self-reported)
- Before and after exercise tracking
- Helps identify exercise tolerance

### Current Streak
- Consecutive days with completed exercises
- Resets if a day is missed
- Motivational metric for patients

---

## 🚀 Usage Tips

### For Patients
1. Check dashboard daily to track progress
2. Celebrate streak achievements
3. Monitor pain trends to understand body response
4. Use the quick-start buttons for today's exercises

### For Doctors
1. Start with Overview Statistics each morning
2. Review "Patients Requiring Attention" list first
3. Click patient names to drill into detailed analytics
4. Use pain and adherence trends to adjust plans
5. Compare patient progress to identify best practices

---

## 🔐 Data Privacy

- All dashboard data is patient-specific
- Doctors only see assigned patients
- Patients only see own data
- No cross-patient data exposure
- Complies with healthcare data privacy standards

---

## 🛠️ Technical Implementation

### Chart Components
- **LineChart**: Trend visualization with interpolation
- **BarChart**: Vertical and horizontal bar displays
- **DonutChart**: Circular progress indicators

### Component Location
```
src/
  components/
    charts/
      LineChart.tsx
      BarChart.tsx
      DonutChart.tsx
  features/
    patient/
      components/
        PatientDashboard.tsx
    doctor/
      components/
        DoctorDashboard.tsx
```

### Data Flow
1. Backend API provides session data
2. Frontend processes and aggregates metrics
3. Charts render with real-time updates
4. User interactions trigger data refreshes

---

## 📈 Future Enhancements

Planned features:
- [ ] Export dashboard as PDF report
- [ ] Custom date range filtering
- [ ] Comparative analytics across patients
- [ ] Goal-setting interface
- [ ] Exercise recommendation engine
- [ ] Video playback of tracked sessions
- [ ] Social sharing of achievements
- [ ] Gamification elements

---

## 🐛 Troubleshooting

### Dashboard not loading
- Check network connection
- Verify session data is available
- Refresh the page

### Charts showing "No data available"
- Complete at least one exercise session
- Ensure data is syncing from backend
- Check date range filters

### Incorrect metrics
- Verify exercise completion was saved
- Check pain ratings were recorded
- Ensure plan is properly assigned

---

## 📞 Support

For dashboard-related questions or issues:
- Check the main application README
- Review the CONTRIBUTING guide
- Open an issue on GitHub
- Contact the development team

---

**Last Updated**: December 2026
**Version**: 1.0.0
