// Site-wide settings. Change these once and every view updates.
export const CONFIG = {
  batch: 2081,
  college: 'ACEM',
  department: 'BCT · BEI · BCE · BEL Engineering',
  shortName: 'ACEM BATCH 2081',
  hubName: 'MEMORY HUB',
  expectedProfiles: 166, // total batch size across BCT (93), BEI (41), BCE (28), BEL (4)
  departments: {
    BCT: { label: 'BCT', name: 'Computer Engineering' },
    BEI: { label: 'BEI', name: 'Electronics, Communication & Information' },
    BCE: { label: 'BCE', name: 'Civil Engineering' },
    BEL: { label: 'BEL', name: 'Electrical Engineering' },
  },
  benches: [
    { id: 1, label: 'Bench #01', focus: 'Embedded & Robotics' },
    { id: 2, label: 'Bench #02', focus: 'RF & Communication' },
    { id: 3, label: 'Bench #03', focus: 'DSP & AI' },
    { id: 4, label: 'Bench #04', focus: 'IoT & VLSI' },
  ],
};
