{
  description = "pi-neuralwatt";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs/nixos-26.05";
  };

  outputs =
    { nixpkgs, ... }:
    let
      systems = [
        "aarch64-darwin"
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems = nixpkgs.lib.genAttrs systems;

      perSystem = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        {
          devshell = pkgs.mkShell {
            packages = with pkgs; [
              nodejs
              pnpm_11
            ];
          };
        }
      );
    in
    {
      devShells = forAllSystems (system: {
        default = perSystem.${system}.devshell;
      });
    };
}
