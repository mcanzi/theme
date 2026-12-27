// NOAA Global Monitoring Laboratory, https://gml.noaa.gov/grad/solcalc/solareqns.PDF
function themeSun(date) {
  const rad = Math.PI / 180, minute = date.getTime() / 60000;
  const { sin, cos } = Math;
  const year = date.getUTCFullYear(), start = Date.UTC(year, 0);
  const angle = 2 * Math.PI * (date - start - 43200000) / (Date.UTC(year + 1, 0) - start);
  const correction = 229.18 * (.000075 + .001868 * cos(angle) - .032077 * sin(angle) - .014615 * cos(2 * angle) - .040849 * sin(2 * angle));
  const declination = .006918 - .399912 * cos(angle) + .070257 * sin(angle) - .006758 * cos(2 * angle)
    + .000907 * sin(2 * angle) - .002697 * cos(3 * angle) + .00148 * sin(3 * angle);
  const meridian = (180 - (minute % 1440 + correction) / 4) * rad;
  const at = (latitude, longitude) => {
    const lat = latitude * rad, hour = longitude * rad - meridian;
    const horizon = (cos(90.833 * rad) - sin(lat) * sin(declination)) / (cos(lat) * cos(declination));
    const distance = Math.abs(horizon) <= 1 ? (Math.acos(cos(hour)) - Math.acos(horizon)) * 4 / rad : Infinity;
    return { light: cos(hour) >= horizon, distance };
  };
  return { meridian, declination, at };
}
