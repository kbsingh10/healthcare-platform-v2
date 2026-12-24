Vagrant.configure("2") do |config|
  config.vm.box = "ubuntu/jammy64"
  config.vm.hostname = "node1"
  config.vm.network "private_network", ip: "192.168.56.20"
  config.vm.network "public_network"
  config.vm.disk :disk, size: "40GB", primary: true
  config.ssh.forward_agent = true
  config.vm.provider "virtualbox" do |vb|
    vb.cpus = 2
    vb.memory = 4096
  end
  config.vm.provision "shell", inline: <<-SHELL
    apt-get update -y
    apt-get install -y git curl unzip rsync openssl cron
    timedatectl set-timezone Asia/Kathmandu
  SHELL
end
