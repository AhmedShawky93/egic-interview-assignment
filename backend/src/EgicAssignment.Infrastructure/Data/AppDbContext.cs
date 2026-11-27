using EgicAssignment.Core.Entities;
using Microsoft.EntityFrameworkCore;

namespace EgicAssignment.Infrastructure.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Car> Cars => Set<Car>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<CatalogItem> CatalogItems => Set<CatalogItem>();
    public DbSet<TraderLocation> TraderLocations => Set<TraderLocation>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Car>(entity =>
        {
            entity.ToTable("Cars");
            entity.HasKey(c => c.Id);
            entity.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(150);
            entity.Property(c => c.PlateLetters)
                .IsUnicode()
                .HasMaxLength(30);
            entity.Property(c => c.PlateNumbers)
                .HasMaxLength(20);
            entity.Property(c => c.CreatedAtUtc)
                .HasDefaultValueSql("GETUTCDATE()");

            entity.HasMany(c => c.Products)
                .WithOne(p => p.Car)
                .HasForeignKey(p => p.CarId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Product>(entity =>
        {
            entity.ToTable("Products");
            entity.HasKey(p => p.Id);
            entity.Property(p => p.Name)
                .IsRequired()
                .HasMaxLength(150);
            entity.Property(p => p.Quantity)
                .IsRequired();
            entity.Property(p => p.UnitPrice)
                .HasPrecision(18, 2)
                .IsRequired();
        });

        modelBuilder.Entity<CatalogItem>(entity =>
        {
            entity.ToTable("CatalogItems");
            entity.HasKey(c => c.Id);
            entity.Property(c => c.NameAr)
                .IsRequired()
                .IsUnicode()
                .HasMaxLength(150);
            entity.Property(c => c.NameEn)
                .IsRequired()
                .IsUnicode()
                .HasMaxLength(150);
            entity.Property(c => c.DefaultQuantity)
                .IsRequired();
            entity.Property(c => c.UnitPrice)
                .HasPrecision(18, 2)
                .IsRequired();
            entity.Property(c => c.CreatedAtUtc)
                .HasDefaultValueSql("GETUTCDATE()");
        });

        modelBuilder.Entity<TraderLocation>(entity =>
        {
            entity.ToTable("TraderLocations");
            entity.HasKey(l => l.Id);
            entity.HasIndex(l => l.SalCode).IsUnique();
            entity.Property(l => l.SalCode).IsRequired();
            entity.Property(l => l.ShopName)
                .IsRequired()
                .IsUnicode()
                .HasMaxLength(200);
            entity.Property(l => l.Latitude).IsRequired();
            entity.Property(l => l.Longitude).IsRequired();
        });
    }
}
