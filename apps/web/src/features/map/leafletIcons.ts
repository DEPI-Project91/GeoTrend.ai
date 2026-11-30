import L, { type Icon } from "leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIconRetina from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

const defaultIconOptions: Icon.DefaultIconOptions = {
  iconUrl: markerIcon,
  iconRetinaUrl: markerIconRetina,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  shadowSize: [50, 64],
  shadowAnchor: [12, 62],
  popupAnchor: [1, -34],
};

L.Icon.Default.mergeOptions(defaultIconOptions);
