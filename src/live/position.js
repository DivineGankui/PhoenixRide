// Only send a fresh fix after the rider has explicitly started this job.
export const canShare = (job) => ['picked_up', 'in_transit'].includes(job.status)

export function positionFields({ coords, timestamp }, now = Date.now()) {
  const { latitude, longitude, accuracy } = coords
  const age = Math.max(0, now - timestamp) / 1000
  if (
    ![latitude, longitude, accuracy, age].every(Number.isFinite) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    accuracy <= 0 ||
    accuracy > 50000 ||
    age > 15
  ) {
    throw Error('No recent position available. Check your device location and try again.')
  }
  return {
    lat: String(latitude),
    lng: String(longitude),
    accuracy: String(accuracy),
    age: String(age),
  }
}

export function distance(metres) {
  return metres >= 1000 ? (metres / 1000).toFixed(1) + ' km' : Math.ceil(metres) + ' m'
}

export function getFix() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (error) => {
        reject(
          Error(
            error.code === 1
              ? 'Location blocked. Allow location for this site in your browser, then try again.'
              : 'Could not get a GPS fix. Check device location and try again.',
          ),
        )
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 18000 },
    )
  })
}
