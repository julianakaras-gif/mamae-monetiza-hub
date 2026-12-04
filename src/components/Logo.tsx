interface LogoProps {
  size?: number;
  light?: boolean;
}

const Logo = ({ size = 48, light = false }: LogoProps) => {
  const src = light ? "/desperta-logo-escuro.svg" : "/desperta-logo-claro.svg";

  return (
    <img
      src={src}
      alt="desperta."
      style={{ height: size, width: "auto", maxWidth: "100%" }}
      className="object-contain"
    />
  );
};

export default Logo;