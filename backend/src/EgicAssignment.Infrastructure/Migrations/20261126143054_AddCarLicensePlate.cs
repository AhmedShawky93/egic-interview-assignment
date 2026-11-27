using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EgicAssignment.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddCarLicensePlate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PlateLetters",
                table: "Cars",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PlateNumbers",
                table: "Cars",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PlateLetters",
                table: "Cars");

            migrationBuilder.DropColumn(
                name: "PlateNumbers",
                table: "Cars");
        }
    }
}
