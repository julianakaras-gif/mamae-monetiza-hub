interface LogoProps {
  size?: number;
  light?: boolean;
}

const Logo = ({ size = 48, light = false }: LogoProps) => {
  const src = light ? "/talento-logo-escuro.svg" : "/talento-logo-claro.svg";

  return (
    <img
      src={src}
      alt="Logotipo Talento"
      style={{ height: size, width: "auto" }}
      className="object-contain"
    />
  );
};

export default Logo;