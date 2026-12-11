// Roda escondido em cada tela da sala e mantém a luz desenhada. A lógica fica no motor.js.
import OBR, { sdk } from "./obr.js?v=2";
import { iniciarMotor } from "./motor.js?v=2";

iniciarMotor(OBR, sdk);
